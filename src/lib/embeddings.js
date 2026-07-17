// Gemini embeddings.
// The SAME function is used for ingestion and for queries — identical model and
// dimension on both sides, otherwise similarity search returns nonsense.
import { GoogleGenAI } from "@google/genai";

let _client;
function client() {
  if (!_client) {
    if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set");
    _client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return _client;
}

const MODEL = () => process.env.EMBED_MODEL || "gemini-embedding-001";
const DIM = () => Number(process.env.EMBED_DIM || 1024);
// Gemini caps a single embed request; batch to stay under it.
const BATCH = 100;

/** Scale a vector to unit length. Gemini does not normalize output when
 *  outputDimensionality != 3072, and Google recommends normalizing. */
function normalize(v) {
  let norm = 0;
  for (const x of v) norm += x * x;
  norm = Math.sqrt(norm);
  return norm > 0 ? v.map((x) => x / norm) : v;
}

/**
 * Embed an array of texts.
 * @param {string[]} texts
 * @param {"document"|"query"} inputType  Gemini optimizes each via taskType.
 * @returns {Promise<number[][]>} one embedding per input, in order.
 */
export async function embed(texts, inputType = "document") {
  if (texts.length === 0) return [];
  const taskType = inputType === "query" ? "RETRIEVAL_QUERY" : "RETRIEVAL_DOCUMENT";

  const out = [];
  for (let i = 0; i < texts.length; i += BATCH) {
    const batch = texts.slice(i, i + BATCH);
    const res = await client().models.embedContent({
      model: MODEL(),
      contents: batch,
      config: { taskType, outputDimensionality: DIM() },
    });
    // embeddings come back in input order.
    for (const e of res.embeddings) out.push(normalize(e.values));
  }
  return out;
}

/** Convenience: embed a single query string. */
export async function embedQuery(text) {
  const [vec] = await embed([text], "query");
  return vec;
}
