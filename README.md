# Website Chatbot

An embeddable RAG chatbot for your website. It answers visitor questions from your
own site content and captures leads (demo/callback requests) by email.

- **Frontend:** React widget, built to a single `widget.js` you drop on any site (mounts in a Shadow DOM so it can't clash with your CSS).
- **Backend:** Node.js + Express (runs locally or as a Vercel serverless function).
- **Brain:** Google Gemini (answers + embeddings) + Postgres/pgvector (retrieval).
- **Email:** Resend (lead notification to you + auto-reply to the visitor).

## How it works

```
visitor → widget → /api/chat → embed question → pgvector top-k → Gemini (streamed)
                                                   │
                                    capture_lead tool → save lead + email you + email visitor
ingestion:  /api/ingest or `npm run ingest` → crawl site → chunk → embed → store vectors
```

## Prerequisites

Create accounts and get keys for: **Google Gemini** ([AI Studio](https://aistudio.google.com/apikey) —
free tier covers both chat and embeddings), **Resend** (verify a sending domain), and a Postgres
database with `pgvector` (**Supabase** or **Neon** free tier).

## Setup

```bash
# 1. Backend deps
npm install

# 2. Configure
cp .env.example .env      # then fill in the keys

# 3. Create tables (needs DATABASE_URL)
npm run db:init

# 4. Index your website
npm run ingest -- --url https://your-site.com
#   or index a text/FAQ file:
npm run ingest -- --file ./faq.txt --title "FAQ"

# 5. Run the API locally
npm run dev               # http://localhost:3001

# 6. Run the widget dev harness (separate terminal)
cd widget && npm install && npm run dev
```

Open the widget dev URL Vite prints; the chat bubble talks to the local API.

## Deploy (Vercel)

1. Push this repo to GitHub and import it into Vercel.
2. Add every variable from `.env.example` to the Vercel project's Environment Variables.
3. Deploy. Vercel builds the widget (`vercel.json` → `widget/dist`) and serves the
   Express API at `/api/*`.
4. Index your live site once:
   ```bash
   curl -X POST https://YOUR-APP.vercel.app/api/ingest \
     -H "content-type: application/json" \
     -H "x-ingest-secret: $INGEST_SECRET" \
     -d '{"url":"https://your-site.com"}'
   ```

## Embed on your website

Paste one line (swap in your deployed URL):

```html
<script
  src="https://YOUR-APP.vercel.app/widget.js"
  data-bot="default"
  data-color="#4f46e5"
  data-title="Chat with us"
  defer
></script>
```

`data-*` options: `data-bot` (site/bot id), `data-color` (accent), `data-title`,
`data-greeting`, and `data-api` (override the API origin if the widget is hosted
elsewhere). Set `ALLOWED_ORIGINS` in your env to the sites permitted to call the API.

## Model choice

`CHAT_MODEL` defaults to `gemini-3.5-flash` (fast and cheap — great for a public widget).
For the highest quality, set it to `gemini-3.1-pro-preview` — just change the env var.

## Voice (later)

Phase 6 adds a mic button using the browser's built-in Web Speech API (free STT/TTS),
with an optional upgrade to Deepgram + ElevenLabs through the same `/api/chat` pipeline.

## Project layout

```
src/lib/        db, embeddings, chunk, scraper, ingest, gemini, email
src/app.js      Express routes: /api/chat (SSE), /api/ingest, /api/lead
src/server.js   local dev server
api/index.js    Vercel serverless entry (wraps the Express app)
db/schema.sql   Postgres + pgvector tables
scripts/        db-init, ingest (CLI)
widget/         React embeddable widget (Vite library build → widget.js)
```
