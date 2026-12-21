# Orion — Personal AI Assistant

Orion is a responsive, voice-first assistant interface built with Next.js, TypeScript, Tailwind CSS, Framer Motion, and the Vercel AI SDK. Conversations and contacts are stored in the browser on the current device. WhatsApp and email actions open a prefilled app/draft after explicit confirmation; Calendar opens Google Calendar for review. Orion does not silently send messages or schedule events.

## Features

- Local assistant mode runs without an API key or external AI service. It supports quick arithmetic, saved-contact lookup, and confirmed handoffs to mail, WhatsApp, and Google Calendar.
- Optional streaming Gemini chat through the AI SDK when you already have a Google AI Studio key configured.
- Browser speech recognition and speech synthesis when supported by the device/browser, with animated voice-reactive HUD graphics.
- Contact manager and local conversation history.
- Confirm-before-opening flow for email drafts, WhatsApp, and Calendar.
- Responsive PWA manifest and mobile-friendly layout.
- No paid runtime service required. Gemini API usage is governed by Google AI Studio's current free-tier quotas and terms; it is not guaranteed to remain free.

## Requirements

- Node.js 20.9 or newer.
- No API key is required for local assistant mode. Gemini is optional and requires a Google AI Studio API key if you choose that mode.

## Run locally

1. Clone the repository and install its dependencies with `npm install`.
2. Start the development server with `npm run dev`.
3. Open http://localhost:3000. Orion starts in local mode; choose Gemini in Settings only if you have configured its key server-side. The local assistant never sends prompts to the chat API.

Voice input needs microphone permission and a browser that supports the Web Speech API. Voice responses use the device/browser speech synthesizer. Recognition may use a browser-managed speech service, depending on device and browser settings; support and available voices vary.

## Contact and browser storage

Contacts and recent conversation history are stored in localStorage in the browser profile. Local-mode prompts and contact lookups run in the browser and are not sent to an AI service. Data is not synchronized across devices and will be lost if browser site data is cleared. Do not save sensitive information in contacts on a shared device. Remove contacts from the Contacts dialog. Gemini mode sends chat messages and saved contact context to Google's API under its applicable terms.

## External actions and integrations

The current app deliberately uses native zero-cost handoff links for email, WhatsApp, and Calendar. A user must confirm the handoff before it opens. An email handoff creates a draft in the user's configured mail application; WhatsApp uses the saved phone number and opens `wa.me`; Calendar opens the Google Calendar event editor. These handoffs do not provide inbox reading, automatic sending, incoming WhatsApp webhooks, or direct calendar synchronization. The Google OAuth variables in `.env.example` are reserved for a future OAuth-backed integration and are not consumed by this implementation. Do not add OAuth secrets to client code.

## GitHub and Vercel

Push the project to a GitHub repository, then import that repository in Vercel. No environment variables are needed for local mode. To enable optional Gemini mode, set `GOOGLE_GENERATIVE_AI_API_KEY` in the Vercel project's Environment Variables and redeploy. Keep keys server-side; never use a `NEXT_PUBLIC_` prefix.

## Free-tier and privacy notes

Google may change free-tier availability, quotas, and terms. Voice quality and voice choices depend on the operating system and browser. Contact and chat data stays in that browser's local storage; messages sent to Gemini are processed by Google's API under its applicable terms. This project makes no claim that external providers offer permanent free service.
