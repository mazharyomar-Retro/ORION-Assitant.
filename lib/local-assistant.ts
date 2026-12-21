import type { Contact } from "@/components/orion-dashboard"

type LocalReplyOptions = {
  prompt: string
  contacts: Contact[]
  geminiUnavailable?: boolean
}

function formatReply(message: string, geminiUnavailable = false) {
  return geminiUnavailable
    ? `${message}\n\nI stayed in local mode because Gemini isn’t configured. No API key is needed for this response.`
    : message
}

function calculate(prompt: string) {
  const expression = prompt.toLocaleLowerCase()
    .replace(/\b(multiplied by|times|x)\b/g, "*")
    .replace(/\b(divided by|over)\b/g, "/")
    .replace(/\bplus\b/g, "+")
    .replace(/\bminus\b/g, "-")
  const match = expression.match(/(?:what is|calculate|compute|work out|how much is)?\s*(-?\d+(?:\.\d+)?)\s*([+\-*/×÷])\s*(-?\d+(?:\.\d+)?)(?:\s*[?=])?/i)
  if (!match) return null

  const left = Number(match[1])
  const right = Number(match[3])
  const operator = match[2]
  const result = operator === "+" ? left + right
    : operator === "-" ? left - right
      : operator === "*" || operator === "×" ? left * right
        : right === 0 ? null : left / right

  if (result === null || !Number.isFinite(result)) return "I can’t divide by zero. Try a different calculation."
  return `${left} ${operator} ${right} = ${Number(result.toPrecision(10))}.`
}

function findContact(prompt: string, contacts: Contact[]) {
  const normalized = prompt.toLocaleLowerCase()
  return contacts.find((contact) => normalized.includes(contact.name.toLocaleLowerCase()))
}

export function createLocalReply({ prompt, contacts, geminiUnavailable = false }: LocalReplyOptions) {
  const input = prompt.trim()
  const normalized = input.toLocaleLowerCase()
  const contact = findContact(input, contacts)
  const mathReply = calculate(input)

  if (mathReply) return formatReply(mathReply, geminiUnavailable)

  if (/\b(hello|hi|hey|good morning|good afternoon|good evening)\b/i.test(normalized)) {
    return formatReply("Hey, I’m here. I can help with quick calculations, find a saved contact, or prepare an email, message, or calendar handoff for you.", geminiUnavailable)
  }

  if (/\b(what can you do|help|capabilities)\b/i.test(normalized)) {
    return formatReply("I can do quick arithmetic, look up the contacts you’ve saved on this device, and prepare email, WhatsApp, or calendar handoffs. I’ll always wait for your confirmation before opening an action. This local mode doesn’t connect to Gmail, WhatsApp message history, or your live calendar.", geminiUnavailable)
  }

  if (/\b(show|list|find|search)\b.*\b(contacts|address book)\b/i.test(normalized)) {
    if (!contacts.length) return formatReply("Your saved contacts list is empty. Add someone in Contacts, then ask me to look them up.", geminiUnavailable)
    return formatReply(`Your saved contacts are: ${contacts.map(({ name }) => name).join(", ")}. Ask for a specific name if you need their details.`, geminiUnavailable)
  }

  if (/\b(time|date|today)\b/i.test(normalized) && /\b(what|date|time|schedule|calendar|day)\b/i.test(normalized)) {
    const now = new Date()
    const date = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(now)
    const time = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(now)
    return formatReply(`It’s ${date}, ${time}. I don’t have a live calendar connected, so I can’t see your events yet.`, geminiUnavailable)
  }

  if (/\b(email|mail)\b/i.test(normalized)) {
    if (!contact) return formatReply("I can prepare an email draft, but I can’t read or send Gmail in local mode. Add the person to Contacts, then tell me who it’s for and what you’d like it to say.", geminiUnavailable)
    if (!contact.email) return formatReply(`${contact.name} doesn’t have an email address saved yet. Add one in Contacts and I can prepare a draft.`, geminiUnavailable)
    return formatReply(`I found ${contact.name} in your contacts. I can prepare a draft for ${contact.email}, but you’ll review it in your mail app before sending.`, geminiUnavailable)
  }

  if (/\b(whatsapp|text|message)\b/i.test(normalized)) {
    if (!contact) return formatReply("I can open a WhatsApp draft without an API key. Add the person and phone number to Contacts, then tell me what you want the message to say.", geminiUnavailable)
    if (!contact.phone) return formatReply(`${contact.name} doesn’t have a phone number saved yet. Add one in Contacts and I can open a WhatsApp draft for you.`, geminiUnavailable)
    return formatReply(`I found ${contact.name}. I can open a WhatsApp draft with your request, and you’ll review and send it in WhatsApp.`, geminiUnavailable)
  }

  if (/\b(call|phone)\b/i.test(normalized)) {
    if (!contact) return formatReply("I can open your device’s phone dialer without an API key. Add the person and number to Contacts, then ask me to call them.", geminiUnavailable)
    if (!contact.phone) return formatReply(`${contact.name} doesn’t have a phone number saved yet. Add one in Contacts first.`, geminiUnavailable)
    return formatReply(`I found ${contact.name}. I can open your device’s dialer with their number, and you’ll confirm the call there.`, geminiUnavailable)
  }

  if (/\b(open|launch)\b.*\bcalendar\b/i.test(normalized)) {
    return formatReply("I can open Google Calendar in a new tab after you confirm.", geminiUnavailable)
  }

  if (/\b(calendar|meeting|schedule|appointment)\b/i.test(normalized)) {
    return formatReply("I can’t see your live calendar in local mode. If you want to create an event, tell me the title, date, and time; I’ll ask before opening Calendar.", geminiUnavailable)
  }

  if (/\b(unread|inbox|email summary|summari[sz]e.*mail)\b/i.test(normalized)) {
    return formatReply("I can’t read your inbox without a Google connection. Your request stays on this device; no mail data has been accessed.", geminiUnavailable)
  }

  if (contact) {
    const details = [contact.email, contact.phone].filter(Boolean).join(" · ")
    return formatReply(details ? `${contact.name} is saved in your contacts: ${details}.` : `${contact.name} is saved, but there are no contact details yet.`, geminiUnavailable)
  }

  return formatReply("I’m running in local mode, so I can’t generate open-ended answers without an AI service. I can still do quick calculations, look up saved contacts, and prepare confirmed email, WhatsApp, and calendar handoffs. Try “What can you do?” to see the available features.", geminiUnavailable)
}
