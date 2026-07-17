// Express app. Exported so both the local dev server (src/server.js) and the
// Vercel serverless entry (api/index.js) can use it.
import express from "express";
import cors from "cors";
import { streamChat } from "./lib/gemini.js";
import { ingestUrl, ingestText } from "./lib/ingest.js";
import { insertLead } from "./lib/db.js";
import { sendLeadEmails } from "./lib/email.js";

export function createApp() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

  // CORS: allow only configured origins (comma-separated). "*" = allow all.
  const allowed = (process.env.ALLOWED_ORIGINS || "*")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  app.use(
    cors({
      origin(origin, cb) {
        if (allowed.includes("*") || !origin || allowed.includes(origin)) return cb(null, true);
        return cb(new Error("Not allowed by CORS"));
      },
    })
  );

  app.get("/api/health", (_req, res) => res.json({ ok: true }));

  // --- Chat (RAG + streaming over SSE) ---
  app.post("/api/chat", async (req, res) => {
    const { siteId = "default", history = [], message } = req.body || {};
    if (!message || typeof message !== "string") {
      return res.status(400).json({ error: "message is required" });
    }

    // Set up Server-Sent Events.
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);

    try {
      await streamChat({
        siteId,
        history: Array.isArray(history) ? history.slice(-10) : [],
        message,
        onText: (text) => send({ type: "delta", text }),
      });
      send({ type: "done" });
    } catch (e) {
      console.error("chat error:", e);
      send({ type: "error", error: "Something went wrong. Please try again." });
    } finally {
      res.end();
    }
  });

  // --- Ingestion (owner-only) ---
  app.post("/api/ingest", async (req, res) => {
    const secret = req.get("x-ingest-secret");
    if (!process.env.INGEST_SECRET || secret !== process.env.INGEST_SECRET) {
      return res.status(401).json({ error: "unauthorized" });
    }
    const { siteId = "default", url, text, title, maxPages = 40 } = req.body || {};
    try {
      if (url) {
        const result = await ingestUrl({ siteId, url, maxPages });
        return res.json({ ok: true, mode: "url", ...result });
      }
      if (text) {
        const result = await ingestText({ siteId, title, text });
        return res.json({ ok: true, mode: "text", ...result });
      }
      return res.status(400).json({ error: "provide either 'url' or 'text'" });
    } catch (e) {
      console.error("ingest error:", e);
      return res.status(500).json({ error: e.message });
    }
  });

  // --- Direct lead submit (fallback for a plain form, not the chat tool) ---
  app.post("/api/lead", async (req, res) => {
    const { siteId = "default", name, email, message, intent = "info" } = req.body || {};
    if (!name || !email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return res.status(400).json({ error: "valid name and email are required" });
    }
    try {
      await insertLead({ siteId, name, email, message, intent });
      await sendLeadEmails({ name, email, message, intent });
      return res.json({ ok: true });
    } catch (e) {
      console.error("lead error:", e);
      return res.status(500).json({ error: e.message });
    }
  });

  return app;
}
