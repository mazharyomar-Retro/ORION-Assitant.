"use client"

import { useEffect, useRef, useState } from "react"
import { AnimatePresence, motion } from "framer-motion"
import { createLocalReply } from "@/lib/local-assistant"
import { Activity, ArrowUp, AudioLines, Bell, CalendarDays, Check, ChevronDown, CircleHelp, Command, ContactRound, Headphones, Mail, MessageCircle, Mic, MicOff, MoreHorizontal, Phone, Plus, Settings2, ShieldCheck, Sparkles, Volume2, VolumeX, X } from "lucide-react"

export type Contact = { id: string; name: string; email: string; phone: string }
type Message = { role: "user" | "assistant"; content: string }
type Log = { id: number; title: string; detail: string; time: string; icon: "mail" | "calendar" | "message" | "call" }
const initialLogs: Log[] = [{ id: 1, title: "Workspace ready", detail: "Orion is standing by", time: "JUST NOW", icon: "message" }]
const welcome: Message = { role: "assistant", content: "I’m Orion. Local mode works without an API key. Ask me to calculate, find a saved contact, or prepare an action for your confirmation." }

export default function OrionDashboard() {
  const [messages, setMessages] = useState<Message[]>([welcome])
  const [input, setInput] = useState("")
  const [contacts, setContacts] = useState<Contact[]>([])
  const [logs, setLogs] = useState<Log[]>(initialLogs)
  const [modal, setModal] = useState<"contacts" | "settings" | null>(null)
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState(true)
  const [voiceActive, setVoiceActive] = useState(false)
  const [voiceAvailable, setVoiceAvailable] = useState(false)
  const [voiceError, setVoiceError] = useState("")
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([])
  const [voice, setVoice] = useState("Natural voice")
  const [assistantMode, setAssistantMode] = useState<"local" | "gemini">("local")
  const [todayLabel, setTodayLabel] = useState("")
  const [busy, setBusy] = useState(false)
  const [contactDraft, setContactDraft] = useState({ name: "", email: "", phone: "" })
  const [pending, setPending] = useState<{ kind: string; recipient: string; detail: string } | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const recognition = useRef<SpeechRecognition | null>(null)
  const sendMessageRef = useRef<(text: string) => void>(() => {})

  useEffect(() => {
    setTodayLabel(new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date()).toUpperCase())
    try {
      const saved = localStorage.getItem("orion.contacts")
      const history = localStorage.getItem("orion.history")
      const mode = localStorage.getItem("orion.mode")
      if (saved) setContacts(JSON.parse(saved))
      if (history) setMessages(JSON.parse(history))
      if (mode === "gemini") setAssistantMode("gemini")
    } catch { /* Ignore corrupt or unavailable local browser storage. */ }
  }, [])
  useEffect(() => { localStorage.setItem("orion.contacts", JSON.stringify(contacts)) }, [contacts])
  useEffect(() => { localStorage.setItem("orion.history", JSON.stringify(messages.slice(-50))) }, [messages])
  useEffect(() => { localStorage.setItem("orion.mode", assistantMode) }, [assistantMode])
  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" }) }, [messages, pending])
  useEffect(() => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognition) return
    setVoiceAvailable(true)
    const instance = new Recognition()
    instance.continuous = false
    instance.interimResults = false
    instance.lang = navigator.language || "en-US"
    instance.onresult = (event) => {
      const transcript = event.results[0][0].transcript.trim()
      if (transcript) sendMessageRef.current(transcript)
    }
    instance.onend = () => setListening(false)
    instance.onerror = (event) => {
      setListening(false)
      setVoiceError(event.error === "not-allowed" ? "Microphone permission is blocked. Allow microphone access in your browser settings." : "Voice input isn’t available right now. You can type instead.")
    }
    recognition.current = instance
    return () => instance.abort()
  }, [])
  useEffect(() => {
    if (!("speechSynthesis" in window)) return
    const updateVoices = () => setAvailableVoices(window.speechSynthesis.getVoices())
    updateVoices()
    window.speechSynthesis.addEventListener("voiceschanged", updateVoices)
    return () => window.speechSynthesis.removeEventListener("voiceschanged", updateVoices)
  }, [])

  function toggleListening() {
    if (!recognition.current) {
      setVoiceError("Voice input isn’t supported in this browser. You can still type to Orion.")
      return
    }
    if (listening) {
      recognition.current.stop()
      return
    }
    setVoiceError("")
    setListening(true)
    try { recognition.current.start() } catch { setListening(false); setVoiceError("Voice input is already starting. Try again in a moment.") }
  }

  function speak(text: string) {
    if (!speaking || !("speechSynthesis" in window)) return
    window.speechSynthesis.cancel()
    const utterance = new SpeechSynthesisUtterance(text.replace(/https?:\/\/\S+/g, "link").replace(/[*_`#]/g, ""))
    const voices = availableVoices.length ? availableVoices : window.speechSynthesis.getVoices()
    const preference = voice === "Bright voice" ? /female|natural|neural|siri|google|microsoft/i : /natural|neural|siri|google|microsoft/i
    const preferred = voices.find((item) => preference.test(item.name) && item.lang.startsWith("en")) || voices.find((item) => item.lang.startsWith("en")) || voices[0]
    if (preferred) utterance.voice = preferred
    utterance.rate = voice === "Calm voice" ? 0.88 : voice === "Bright voice" ? 1.02 : 0.94
    utterance.pitch = voice === "Bright voice" ? 1.08 : 1.01
    utterance.onstart = () => setVoiceActive(true)
    utterance.onend = () => setVoiceActive(false)
    utterance.onerror = () => setVoiceActive(false)
    window.speechSynthesis.speak(utterance)
  }

  async function sendMessage(text = input) {
    const prompt = text.trim()
    if (!prompt || busy) return
    setInput("")
    const next = [...messages, { role: "user" as const, content: prompt }]
    setMessages(next)
    setBusy(true)
    try {
      let answer = ""
      if (assistantMode === "local") {
        await new Promise((resolve) => window.setTimeout(resolve, 140))
        answer = createLocalReply({ prompt, contacts })
        setMessages((items) => [...items, { role: "assistant", content: answer }])
      } else {
        const response = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: next.slice(-20), contacts, mode: assistantMode }) })
        if (!response.ok || !response.body) throw new Error("Orion couldn’t respond just now. Please try local mode or try again.")
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        setMessages((items) => [...items, { role: "assistant", content: "" }])
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          answer += decoder.decode(value, { stream: true })
          setMessages((items) => items.map((item, index) => index === items.length - 1 ? { ...item, content: answer } : item))
        }
      }
      speak(answer)
      const wantsCalendarAction = /\b(create|schedule|book|add|set up)\b/i.test(prompt) && /\b(calendar|meeting|event|appointment)\b/i.test(prompt)
      const action = /\b(email|mail)\b/i.test(prompt) ? "mail" : wantsCalendarAction ? "calendar" : /\bwhatsapp|message|text\b/i.test(prompt) ? "message" : /\b(call|phone)\b/i.test(prompt) ? "call" : null
      const match = contacts.find((contact) => prompt.toLocaleLowerCase().includes(contact.name.toLocaleLowerCase()))
      const hasRequiredContact = action === "mail" ? Boolean(match?.email) : action === "message" || action === "call" ? Boolean(match?.phone) : true
      if (action && hasRequiredContact) setPending({ kind: action, recipient: match?.name || "recipient", detail: prompt })
    } catch (error) {
      const content = error instanceof Error ? error.message : "Something went wrong. Please try again."
      setMessages((items) => [...items, { role: "assistant", content }])
    } finally { setBusy(false) }
  }

  sendMessageRef.current = sendMessage

  function confirmAction() {
    if (!pending) return
    const recipient = contacts.find((person) => person.name === pending.recipient)
    const detail = pending.detail
    if (pending.kind === "message" && recipient?.phone) {
      const body = encodeURIComponent(detail.replace(/^(whatsapp|message|text)\s+/i, ""))
      window.open(`https://wa.me/${recipient.phone.replace(/\D/g, "")}?text=${body}`, "_blank", "noopener,noreferrer")
      addLog("WhatsApp opened", `Prepared a message for ${recipient.name}`, "message")
    } else if (pending.kind === "mail" && recipient?.email) {
      const subject = encodeURIComponent("Message from Orion")
      const body = encodeURIComponent(detail)
      window.location.href = `mailto:${recipient.email}?subject=${subject}&body=${body}`
      addLog("Email draft opened", `Prepared a message for ${recipient.name}`, "mail")
    } else if (pending.kind === "call" && recipient?.phone) {
      const number = recipient.phone.replace(/[^+\d]/g, "")
      window.location.href = `tel:${number}`
      addLog("Phone dialer opened", `Ready to call ${recipient.name}`, "call")
    } else if (pending.kind === "calendar") {
      window.open("https://calendar.google.com/calendar/u/0/r/eventedit", "_blank", "noopener,noreferrer")
      addLog("Calendar opened", "Review and create your meeting", "calendar")
    } else {
      setMessages((items) => [...items, { role: "assistant", content: `I don’t have the details to prepare that action. Check ${pending.recipient}’s contact information and try again.` }])
    }
    setPending(null)
  }
  function addLog(title: string, detail: string, icon: Log["icon"]) {
    setLogs((items) => [{ id: Date.now(), title, detail, time: "JUST NOW", icon }, ...items].slice(0, 6))
  }

  function saveContact(event: React.FormEvent) {
    event.preventDefault()
    if (!contactDraft.name.trim()) return
    setContacts((items) => [...items, { id: crypto.randomUUID(), ...contactDraft, name: contactDraft.name.trim() }])
    setContactDraft({ name: "", email: "", phone: "" })
  }

  const suggestions = ["What can you do?", "Calculate 12 × 8", "Show my saved contacts"]
  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Orion home"><span className="brand-mark"><Sparkles size={17} /></span><span>ORION</span></a>
        <div className="top-center"><span className="status-dot" /> {assistantMode === "local" ? "LOCAL MODE · NO API KEY" : "GEMINI MODE · KEY REQUIRED"} <span className="divider">/</span> {assistantMode === "local" ? "LOCAL REPLIES" : "GOOGLE API"}</div>
        <div className="top-actions"><button className="icon-button" aria-label="Manage contacts" onClick={() => setModal("contacts")}><ContactRound size={18} /></button><button className="icon-button" aria-label="Settings" onClick={() => setModal("settings")}><Settings2 size={18} /></button><span className="avatar">O</span></div>
      </header>

      <div className="dashboard-grid">
        <aside className="left-rail">
          <div className="section-label">YOUR SPACE</div>
          <button className="rail-link active"><Command size={17} /> Assistant <span className="rail-dot" /></button>
          <button className="rail-link" onClick={() => setModal("contacts")}><ContactRound size={17} /> Contacts <span className="count">{contacts.length}</span></button>
          <div className="rail-divider" />
          <div className="section-label">QUICK ACTIONS</div>
          <button className="rail-link" onClick={() => sendMessage("What’s on my calendar today?")}><CalendarDays size={17} /> My calendar</button>
          <button className="rail-link" onClick={() => sendMessage("Summarize my unread email")}><Mail size={17} /> Inbox summary</button>
          <div className="rail-bottom"><div className="privacy-card"><ShieldCheck size={17} /><div><strong>{assistantMode === "local" ? "Local by design" : "Gemini · key required"}</strong><span>{assistantMode === "local" ? "No AI service receives your prompts" : "Google receives prompts when configured"}</span></div></div><button className="help-link"><CircleHelp size={15} /> Help & feedback</button></div>
        </aside>

        <section className="assistant-column" aria-label="Assistant conversation">
          <div className="greeting"><div><div className="eyebrow">{todayLabel || "YOUR LOCAL ASSISTANT"}</div><h1>Good morning<span className="cyan">.</span></h1><p>Your day, a little more in sync.</p></div><button className="date-pill" aria-label="Today"><CalendarDays size={14} /> TODAY <ChevronDown size={13} /></button></div>
          <div className="orb-stage">
            <div className={`orb-halo ${listening || voiceActive ? "active" : ""}`}><div className="orb-ring ring-one" /><div className="orb-ring ring-two" /><motion.button className={`voice-orb ${listening ? "listening" : busy ? "thinking" : ""}`} onClick={toggleListening} aria-label={listening ? "Stop listening" : "Start voice input"} aria-pressed={listening} animate={listening || voiceActive || busy ? { scale: [1, 1.045, 1] } : { scale: 1 }} transition={{ duration: 1.6, repeat: listening || voiceActive || busy ? Infinity : 0 }}><span className="orb-core" /><AudioLines className="orb-icon" size={24} /></motion.button></div><div className="orb-caption"><span className="live-dot" />{listening ? "I’M LISTENING" : voiceActive ? "ORION IS SPEAKING" : busy ? "THINKING" : "READY WHEN YOU ARE"}</div><div className="orb-hint" role="status" aria-live="polite">{voiceError || (listening ? "Speak naturally, then pause" : voiceAvailable ? "Tap to speak; Orion replies aloud" : "Voice input isn’t supported here — type below")}</div><div className={`motion-spectrum ${listening || voiceActive || busy ? "active" : ""}`} aria-hidden="true">{Array.from({ length: 18 }, (_, index) => <span key={index} className={`spectrum-bar spectrum-${index % 6}`} />)}</div>
          </div>
          <div className="chat-panel"><div className="chat-heading"><div className="mini-orb"><Sparkles size={13} /></div><span>YOUR ASSISTANT</span><span className="chat-time">TODAY</span></div><div className="messages" ref={scrollRef} aria-live="polite">{messages.map((message, index) => <div className={`message ${message.role}`} key={index}><div className="message-avatar">{message.role === "assistant" ? <Sparkles size={13} /> : "Y"}</div><div className="message-content"><span className="message-author">{message.role === "assistant" ? "ORION" : "YOU"}</span><p>{message.content || <span className="typing">Thinking<span>.</span><span>.</span><span>.</span></span>}</p></div></div>)}{pending && <div className="confirm-card"><div className="confirm-icon"><ShieldCheck size={16} /></div><div className="confirm-copy"><strong>Ready for your approval</strong><span>{pending.kind === "mail" ? `Open an email draft to ${pending.recipient}? Review it before sending.` : pending.kind === "calendar" ? "Open Calendar to review this event?" : pending.kind === "call" ? `Open the phone dialer for ${pending.recipient}?` : `Open WhatsApp for ${pending.recipient}? Review and send it there.`}</span></div><button className="confirm-button" onClick={confirmAction}><Check size={14} /> Confirm</button><button className="dismiss-button" aria-label="Dismiss action" onClick={() => setPending(null)}><X size={15} /></button></div>}</div>
            {messages.length === 1 && <div className="suggestions">{suggestions.map((suggestion) => <button key={suggestion} onClick={() => sendMessage(suggestion)}>{suggestion}<ArrowUp size={13} /></button>)}</div>}
            <form className="composer" onSubmit={(event) => { event.preventDefault(); sendMessage() }}><input aria-label="Message Orion" placeholder="Ask Orion anything…" value={input} onChange={(event) => setInput(event.target.value)} /><button type="button" className="composer-tool" aria-label={listening ? "Stop voice input" : "Voice input"} aria-pressed={listening} onClick={toggleListening}>{listening ? <MicOff size={17} /> : <Mic size={17} />}</button><button className="send-button" type="submit" disabled={!input.trim() || busy} aria-label="Send message"><ArrowUp size={18} /></button></form><div className="composer-note"><ShieldCheck size={11} /> {assistantMode === "local" ? "PRIVATE BY DESIGN" : "GOOGLE API WHEN CONFIGURED"} <span>·</span> {assistantMode === "local" ? "LOCAL MODE · NO API KEY REQUIRED" : "GEMINI · KEY REQUIRED"}</div>
          </div>
        </section>

        <aside className="right-rail"><div className="rail-panel"><div className="panel-header"><div><div className="section-label">AT A GLANCE</div><h2>Today</h2></div><button className="icon-button small" aria-label="More options"><MoreHorizontal size={17} /></button></div><div className="agenda-empty"><div className="calendar-icon"><CalendarDays size={18} /></div><div><strong>No calendar connected</strong><span>Orion can’t read live events locally. Open Google Calendar after confirmation.</span></div></div><button className="connect-calendar" onClick={() => sendMessage("Open Google Calendar")}>Open Google Calendar <ArrowUp size={13} /></button></div>
          <div className="rail-panel activity-panel"><div className="panel-header"><div><div className="section-label">ACTIVITY</div><h2>Action log <span className="activity-count">{logs.length}</span></h2></div><Activity size={16} className="activity-indicator" /></div><div className="activity-list">{logs.map((log) => <div className="activity-item" key={log.id}><div className={`activity-icon ${log.icon}`}>{log.icon === "mail" ? <Mail size={14} /> : log.icon === "calendar" ? <CalendarDays size={14} /> : log.icon === "call" ? <Phone size={14} /> : <MessageCircle size={14} />}</div><div className="activity-copy"><strong>{log.title}</strong><span>{log.detail}</span></div><span className="activity-time">{log.time}</span></div>)}</div></div>
          <div className="voice-card"><div className="voice-card-icon"><Headphones size={17} /></div><div><strong>Voice mode</strong><span>Natural, hands-free help</span></div><button className={`toggle ${speaking ? "on" : ""}`} aria-label={speaking ? "Mute voice output" : "Enable voice output"} onClick={() => setSpeaking(!speaking)}>{speaking ? <Volume2 size={14} /> : <VolumeX size={14} />}</button></div>
          <div className="free-note"><span className="free-dot" /> {assistantMode === "local" ? "LOCAL ASSISTANT · NO API KEY REQUIRED" : "GEMINI MODE · API KEY REQUIRED"}</div>
        </aside>
      </div>

      <AnimatePresence>{modal && <motion.div className="modal-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) setModal(null) }}><motion.section className="modal" initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 10, opacity: 0 }} role="dialog" aria-modal="true" aria-labelledby="modal-title"><div className="modal-header"><div><span className="section-label">ORION SETTINGS</span><h2 id="modal-title">{modal === "contacts" ? "Your contacts" : "Preferences"}</h2></div><button className="icon-button" onClick={() => setModal(null)} aria-label="Close dialog"><X size={17} /></button></div>{modal === "contacts" ? <><p className="modal-description">Add the people you reach out to. Your contacts stay on this device.</p><form className="contact-form" onSubmit={saveContact}><input aria-label="Contact name" placeholder="Full name" value={contactDraft.name} onChange={(event) => setContactDraft({ ...contactDraft, name: event.target.value })} required /><input aria-label="Contact email" type="email" placeholder="Email address" value={contactDraft.email} onChange={(event) => setContactDraft({ ...contactDraft, email: event.target.value })} /><input aria-label="Contact phone" type="tel" placeholder="Phone number (international format)" value={contactDraft.phone} onChange={(event) => setContactDraft({ ...contactDraft, phone: event.target.value })} /><button type="submit" className="primary-button"><Plus size={15} /> Add contact</button></form><div className="contact-list">{contacts.length ? contacts.map((contact) => <div className="contact-row" key={contact.id}><span className="contact-avatar">{contact.name[0]?.toUpperCase()}</span><div><strong>{contact.name}</strong><span>{contact.email || contact.phone || "No details added"}</span></div><button aria-label={`Remove ${contact.name}`} onClick={() => setContacts((items) => items.filter((item) => item.id !== contact.id))}><X size={15} /></button></div>) : <div className="empty-contacts">Your address book is waiting for its first name.</div>}</div></> : <><p className="modal-description">{assistantMode === "local" ? "Local mode runs on this device with no API key. Your prompts aren’t sent to an AI service." : "Gemini requires a server-side API key. Without one, Orion replies locally; when configured, prompts and saved contact details go to Google."}</p><div className="setting-row"><div><strong>Assistant mode</strong><span>Local assistant works without a key</span></div><select aria-label="Assistant mode" value={assistantMode} onChange={(event) => setAssistantMode(event.target.value as "local" | "gemini")}><option value="local">Local · no key</option><option value="gemini">Gemini · key required</option></select></div><div className="setting-row"><div><strong>Voice responses</strong><span>Read Orion’s replies aloud</span></div><button className={`toggle ${speaking ? "on" : ""}`} aria-label="Toggle voice responses" onClick={() => setSpeaking(!speaking)}>{speaking ? <Volume2 size={14} /> : <VolumeX size={14} />}</button></div><div className="setting-row"><div><strong>Speech voice</strong><span>Choose the most natural voice available</span></div><select aria-label="Speech voice" value={voice} onChange={(event) => setVoice(event.target.value)}><option>Natural voice</option><option>Calm voice</option><option>Bright voice</option></select></div><div className="settings-footnote"><ShieldCheck size={15} /> {assistantMode === "local" ? "Contacts and conversation history stay in this browser. Voice recognition uses your browser’s speech service." : "History stays here; Gemini receives prompts and contact context. Voice recognition uses your browser’s speech service."}</div></>}</motion.section></motion.div>}</AnimatePresence>
      <footer className="mobile-footer"><button aria-label="Assistant"><Sparkles size={18} /></button><button aria-label="Contacts" onClick={() => setModal("contacts")}><ContactRound size={18} /></button><button aria-label="Calendar" onClick={() => sendMessage("What’s on my schedule today?")}><CalendarDays size={18} /></button><button aria-label="Settings" onClick={() => setModal("settings")}><Settings2 size={18} /></button></footer>
    </main>
  )
}
