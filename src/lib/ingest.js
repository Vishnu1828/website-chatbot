// Ingestion orchestrator: crawl (or take raw text) -> chunk -> embed -> store.
import { crawlSite } from "./scraper.js";
import { chunkText } from "./chunk.js";
import { embed } from "./embeddings.js";
import { insertDocument, insertChunks } from "./db.js";

// Gemini caps batch size; keep embed calls modest.
const EMBED_BATCH = 96;

/** Chunk one page's text, embed in batches, and store as a document + chunks. */
async function ingestPage({ siteId, url, title, text, source }) {
  const chunks = chunkText(text);
  if (chunks.length === 0) return 0;

  const documentId = await insertDocument({ siteId, url, title, source });

  let stored = 0;
  for (let i = 0; i < chunks.length; i += EMBED_BATCH) {
    const batch = chunks.slice(i, i + EMBED_BATCH);
    const vectors = await embed(batch, "document");
    const items = batch.map((content, j) => ({ content, embedding: vectors[j] }));
    stored += await insertChunks(documentId, siteId, items);
  }
  return stored;
}

/**
 * Crawl a site URL and index every page.
 * @returns {Promise<{pages:number, chunks:number}>}
 */
export async function ingestUrl({ siteId = "default", url, maxPages = 40 }) {
  const pages = await crawlSite(url, maxPages);
  let chunks = 0;
  for (const p of pages) {
    chunks += await ingestPage({ siteId, url: p.url, title: p.title, text: p.text, source: "crawl" });
  }
  return { pages: pages.length, chunks };
}

/**
 * Index a raw block of text (manual paste / uploaded doc) — the fallback path.
 * @returns {Promise<{chunks:number}>}
 */
export async function ingestText({ siteId = "default", title, text }) {
  const chunks = await ingestPage({ siteId, url: null, title, text, source: "manual" });
  return { chunks };
}
