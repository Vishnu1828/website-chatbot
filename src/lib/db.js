// Postgres + pgvector access layer.
// Shared by ingestion (write vectors) and chat (read via similarity search).
import pg from "pg";

const { Pool } = pg;

let _pool;

/** Lazily create a single shared connection pool. */
export function pool() {
  if (!_pool) {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is not set");
    }
    _pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      // Supabase/Neon require TLS; allow their managed certs.
      ssl: process.env.DATABASE_URL.includes("localhost")
        ? false
        : { rejectUnauthorized: false },
      max: 5,
    });
  }
  return _pool;
}

export function query(text, params) {
  return pool().query(text, params);
}

/** pgvector expects a literal like '[0.12,0.34,...]'. */
export function toVectorLiteral(embedding) {
  return `[${embedding.join(",")}]`;
}

/** Insert a document row and return its id. */
export async function insertDocument({ siteId, url, title, source }) {
  const { rows } = await query(
    `insert into documents (site_id, url, title, source)
     values ($1, $2, $3, $4)
     returning id`,
    [siteId, url ?? null, title ?? null, source]
  );
  return rows[0].id;
}

/** Bulk-insert chunks for a document. `items` = [{ content, embedding }]. */
export async function insertChunks(documentId, siteId, items) {
  if (items.length === 0) return 0;
  // Build a multi-row insert with numbered placeholders.
  const values = [];
  const placeholders = items.map((it, i) => {
    const base = i * 4;
    values.push(documentId, siteId, it.content, toVectorLiteral(it.embedding));
    return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4})`;
  });
  await query(
    `insert into chunks (document_id, site_id, content, embedding)
     values ${placeholders.join(", ")}`,
    values
  );
  return items.length;
}

/**
 * Cosine-similarity search. Returns the top-k most relevant chunks for a site.
 * `<=>` is pgvector's cosine-distance operator (smaller = closer).
 */
export async function searchChunks(siteId, queryEmbedding, k = 6) {
  const { rows } = await query(
    `select content, 1 - (embedding <=> $2) as score
       from chunks
      where site_id = $1
      order by embedding <=> $2
      limit $3`,
    [siteId, toVectorLiteral(queryEmbedding), k]
  );
  return rows; // [{ content, score }]
}

export async function insertLead({ siteId, name, email, message, intent }) {
  const { rows } = await query(
    `insert into leads (site_id, name, email, message, intent)
     values ($1, $2, $3, $4, $5)
     returning id`,
    [siteId, name, email, message ?? null, intent ?? null]
  );
  return rows[0].id;
}
