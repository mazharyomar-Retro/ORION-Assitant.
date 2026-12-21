import { google } from "@ai-sdk/google"
import { streamText } from "ai"
import { z } from "zod"
import { createLocalReply } from "@/lib/local-assistant"

export const runtime = "nodejs"

const messageSchema = z.object({ role: z.enum(["user", "assistant"]), content: z.string().min(1).max(4000) })
const contactSchema = z.object({ id: z.string(), name: z.string().max(120), email: z.string().email().or(z.literal("")), phone: z.string().max(40) })
const payloadSchema = z.object({
  messages: z.array(messageSchema).min(1).max(20),
  contacts: z.array(contactSchema).max(200).default([]),
  mode: z.enum(["local", "gemini"]).default("local"),
})

function streamLocalReply(text: string, signal: AbortSignal) {
  const encoder = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for (let offset = 0; offset < text.length; offset += 24) {
          if (signal.aborted) break
          controller.enqueue(encoder.encode(text.slice(offset, offset + 24)))
          await new Promise((resolve) => setTimeout(resolve, 22))
        }
      } finally {
        controller.close()
      }
    },
  })
  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Content-Type-Options": "nosniff",
    },
  })
}

export async function POST(request: Request) {
  const payload = await request.json().catch(() => null)
  const parsed = payloadSchema.safeParse(payload)
  if (!parsed.success) return Response.json({ error: "Invalid conversation." }, { status: 400 })

  const { messages, contacts, mode } = parsed.data
  const latest = messages.at(-1)
  if (!latest || latest.role !== "user") return Response.json({ error: "Send a user message to continue." }, { status: 400 })

  const hasGeminiKey = Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY)
  if (mode === "local" || !hasGeminiKey) {
    return streamLocalReply(createLocalReply({
      prompt: latest.content,
      contacts,
      geminiUnavailable: mode === "gemini" && !hasGeminiKey,
    }), request.signal)
  }

  const names = contacts.map(({ name, email, phone }) => `${name}${email ? ` (${email})` : ""}${phone ? ` (${phone})` : ""}`).join(", ") || "No saved contacts"
  const result = streamText({
    model: google("gemini-2.5-flash"),
    system: `You are Orion, a sharp, attentive executive assistant. Be warm, concise, and natural. Never claim an action has been sent or scheduled. The interface will ask for explicit confirmation before opening an email draft, WhatsApp chat, or Calendar. You cannot access a mailbox or calendar directly in this version; explain that clearly and offer safe next steps. Saved contacts: ${names}. Never reveal contact details unless relevant to the user's request.`,
    messages: messages.map(({ role, content }) => ({ role, content })),
    abortSignal: request.signal,
  })
  return result.toTextStreamResponse()
}
