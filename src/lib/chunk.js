// Split long text into overlapping chunks for embedding.
// We size chunks by characters as a cheap proxy for tokens
// (~4 chars/token → ~700 tokens ≈ 2800 chars).

const CHUNK_CHARS = 2800;
const OVERLAP_CHARS = 300;

/**
 * Split text into chunks, preferring paragraph/sentence boundaries so we don't
 * cut mid-sentence. Returns trimmed, non-empty chunks.
 * @param {string} text
 * @returns {string[]}
 */
export function chunkText(text) {
  const clean = (text || "").replace(/\s+\n/g, "\n").replace(/[ \t]+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= CHUNK_CHARS) return [clean];

  const chunks = [];
  let start = 0;

  while (start < clean.length) {
    let end = Math.min(start + CHUNK_CHARS, clean.length);

    if (end < clean.length) {
      // Try to break on a paragraph, then a sentence, then a space.
      const window = clean.slice(start, end);
      const para = window.lastIndexOf("\n\n");
      const sentence = window.lastIndexOf(". ");
      const space = window.lastIndexOf(" ");
      const brk = para > CHUNK_CHARS * 0.5 ? para
        : sentence > CHUNK_CHARS * 0.5 ? sentence + 1
        : space > 0 ? space
        : -1;
      if (brk > 0) end = start + brk;
    }

    const piece = clean.slice(start, end).trim();
    if (piece) chunks.push(piece);

    if (end >= clean.length) break;
    start = Math.max(end - OVERLAP_CHARS, start + 1);
  }

  return chunks;
}
