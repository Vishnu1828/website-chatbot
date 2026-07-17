// CLI ingestion. Crawl a URL and index it, or index a text file.
//
//   npm run ingest -- --url https://example.com [--site default] [--max 40]
//   npm run ingest -- --file ./faq.txt --title "FAQ" [--site default]
import { readFile } from "node:fs/promises";
import { ingestUrl, ingestText } from "../src/lib/ingest.js";
import { pool } from "../src/lib/db.js";

function arg(name, def) {
  const i = process.argv.indexOf(`--${name}`);
  return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : def;
}

const siteId = arg("site", "default");
const url = arg("url");
const file = arg("file");
const title = arg("title");
const maxPages = parseInt(arg("max", "40"), 10);

try {
  if (url) {
    console.log(`Crawling ${url} (max ${maxPages} pages)...`);
    const r = await ingestUrl({ siteId, url, maxPages });
    console.log(`Done: ${r.pages} pages, ${r.chunks} chunks indexed.`);
  } else if (file) {
    const text = await readFile(file, "utf8");
    console.log(`Indexing ${file}...`);
    const r = await ingestText({ siteId, title: title || file, text });
    console.log(`Done: ${r.chunks} chunks indexed.`);
  } else {
    console.error("Provide --url <url> or --file <path>");
    process.exit(1);
  }
} catch (e) {
  console.error("Ingestion failed:", e.message);
  process.exit(1);
} finally {
  await pool().end();
}
