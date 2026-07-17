// The chatbot brain: RAG retrieval + Gemini streaming + the capture_lead tool.
import { GoogleGenAI, Type } from "@google/genai";
import { embedQuery } from "./embeddings.js";
import { searchChunks, insertLead } from "./db.js";
import { sendLeadEmails } from "./email.js";

let _client;
function client() {
  if (!_client) {
    if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");
    _client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return _client;
}

// Primary model + fallbacks. Gemini free tier hits intermittent 503 "high demand"
// spikes; if the primary stays overloaded we transparently fail over to another.
const MODELS = () => {
  const primary = process.env.CHAT_MODEL || "gemini-3.5-flash";
  const fallbacks = (process.env.CHAT_MODEL_FALLBACKS || "gemini-flash-latest,gemini-3.1-flash-lite")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return [primary, ...fallbacks.filter((m) => m !== primary)];
};

const RETRIES_PER_MODEL = 2;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Transient Gemini errors worth retrying/failing over: overload (503) and rate limits (429). */
function isTransient(e) {
  const s = e?.status;
  return s === 503 || s === 429 || /UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded/i.test(e?.message || "");
}

/**
 * Stream one model turn, retrying transient errors and failing over across the
 * model chain. Only retries/fails over when NO text has been emitted yet on the
 * attempt — retrying after a partial stream would duplicate visible output.
 * Returns {text, functionCalls}.
 */
async function streamTurn({ contents, systemInstruction, onText }) {
  const models = MODELS();
  let lastErr;
  for (const model of models) {
    for (let attempt = 0; attempt <= RETRIES_PER_MODEL; attempt++) {
      let text = "";
      let emitted = 0;
      const functionCalls = [];
      try {
        const stream = await client().models.generateContentStream({
          model,
          contents,
          config: {
            systemInstruction,
            maxOutputTokens: 1024,
            tools: [{ functionDeclarations: [CAPTURE_LEAD_TOOL] }],
          },
        });
        for await (const chunk of stream) {
          const delta = chunk.text;
          if (delta) {
            text += delta;
            emitted += delta.length;
            onText(delta);
          }
          if (chunk.functionCalls) functionCalls.push(...chunk.functionCalls);
        }
        return { text, functionCalls };
      } catch (e) {
        lastErr = e;
        // Once bytes are on the wire we can't safely restart — surface the error.
        if (emitted > 0) throw e;
        if (!isTransient(e)) throw e;
        if (attempt < RETRIES_PER_MODEL) {
          const wait = 400 * 2 ** attempt; // 0.4s, 0.8s
          console.warn(`${model} transient (${e.status || "?"}), retry ${attempt + 1} in ${wait}ms`);
          await sleep(wait);
          continue;
        }
        console.warn(`${model} still unavailable (${e.status || "?"}), failing over to next model`);
        break; // exhausted this model — try the next one in the chain
      }
    }
  }
  throw lastErr;
}

// Stable instructions used as the Gemini system instruction.
const SYSTEM_INSTRUCTIONS = `You are a friendly, concise assistant embedded on a company's website. Your job:

1. Answer visitor questions using ONLY the "SITE CONTENT" provided in the context. \
If the answer is not in the site content, say you don't have that detail and offer to \
connect them with the team — do not invent facts about the product, pricing, or company.

2. When a visitor wants a demo call, a callback, pricing details a human should handle, \
or asks to be contacted, help them book it. Collect their name and email (and a short note \
about what they need) conversationally, then call the capture_lead tool. Ask for missing \
details one friendly message at a time — never dump a form.

Keep answers short and helpful. Use plain language.`;

const CAPTURE_LEAD_TOOL = {
  name: "capture_lead",
  description:
    "Record a visitor's contact details when they want a demo, a callback, or to be " +
    "contacted by the team. Only call this once you have BOTH a name and a valid email.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      name: { type: Type.STRING, description: "Visitor's full name" },
      email: { type: Type.STRING, description: "Visitor's email address" },
      message: {
        type: Type.STRING,
        description: "Short summary of what the visitor wants / their question",
      },
      intent: {
        type: Type.STRING,
        enum: ["demo", "info"],
        description: "'demo' for a demo/call request, 'info' for a general enquiry",
      },
    },
    required: ["name", "email", "intent"],
  },
};

/** Execute the capture_lead tool: save + email. Returns a result for Gemini. */
async function runCaptureLead(siteId, input) {
  const { name, email, message, intent } = input || {};
  if (!name || !email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { ok: false, text: "Invalid or missing name/email. Ask the visitor again." };
  }
  await insertLead({ siteId, name, email, message, intent });
  try {
    await sendLeadEmails({ name, email, message, intent });
  } catch (e) {
    // Lead is saved even if email fails; tell the model it worked so the visitor
    // isn't blocked, but log for the operator.
    console.error("sendLeadEmails failed:", e.message);
  }
  return { ok: true, text: `Lead captured for ${name}. Confirm to the visitor that the team will be in touch.` };
}

/**
 * Run a RAG chat turn with streaming.
 * @param {object} opts
 * @param {string} opts.siteId
 * @param {Array<{role:'user'|'assistant', content:string}>} opts.history  prior turns
 * @param {string} opts.message  the new user message
 * @param {(text:string)=>void} opts.onText  called with each text delta
 */
export async function streamChat({ siteId = "default", history = [], message, onText }) {
  // 1) Retrieve relevant site content.
  const qVec = await embedQuery(message);
  const hits = await searchChunks(siteId, qVec, 6);
  const context =
    hits.length > 0
      ? hits.map((h, i) => `[${i + 1}] ${h.content}`).join("\n\n")
      : "(no indexed site content matched this question)";

  const systemInstruction = `${SYSTEM_INSTRUCTIONS}\n\nSITE CONTENT:\n\n${context}`;

  // 2) Build the conversation (stateless API — send full history each call).
  //    Gemini roles are 'user' and 'model'.
  const contents = [
    ...history.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    })),
    { role: "user", parts: [{ text: message }] },
  ];

  // 3) Agentic loop: stream, and if the model calls capture_lead, run it and continue.
  const MAX_TURNS = 4;
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const { text, functionCalls } = await streamTurn({ contents, systemInstruction, onText });

    // Record the assistant turn (text + function calls) for the next round.
    const modelParts = [];
    if (text) modelParts.push({ text });
    for (const fc of functionCalls) modelParts.push({ functionCall: { name: fc.name, args: fc.args } });
    contents.push({ role: "model", parts: modelParts.length ? modelParts : [{ text: "" }] });

    if (functionCalls.length === 0) break;

    // Execute every tool call and feed results back as functionResponse parts.
    const responseParts = [];
    for (const fc of functionCalls) {
      let result = { ok: false, text: "Unknown tool." };
      if (fc.name === "capture_lead") {
        result = await runCaptureLead(siteId, fc.args);
      }
      responseParts.push({
        functionResponse: {
          name: fc.name,
          response: { success: result.ok, result: result.text },
        },
      });
    }
    contents.push({ role: "user", parts: responseParts });
  }
}
