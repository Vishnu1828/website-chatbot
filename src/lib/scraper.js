// Crawl a website and extract clean text from each page.
// Default: built-in cheerio crawler (good for server-rendered sites).
// If FIRECRAWL_API_KEY is set, use Firecrawl instead (handles JS-rendered sites).
import { request } from "undici";
import * as cheerio from "cheerio";

const DEFAULT_MAX_PAGES = 40;

/** Normalize a URL and drop the hash fragment. */
function normalize(url) {
  try {
    const u = new URL(url);
    u.hash = "";
    return u.toString();
  } catch {
    return null;
  }
}

/** Extract readable text + title from an HTML string. */
function extractText(html) {
  const $ = cheerio.load(html);
  // Remove boilerplate we never want to index.
  $("script, style, noscript, nav, header, footer, svg, form, iframe").remove();
  const title = $("title").first().text().trim() || $("h1").first().text().trim();
  const main = $("main").length ? $("main") : $("body");
  const text = main
    .text()
    .replace(/\s+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { title, text };
}

/** Collect same-domain links from an HTML page. */
function collectLinks($, baseUrl, origin) {
  const links = new Set();
  $("a[href]").each((_, el) => {
    const href = $(el).attr("href");
    if (!href) return;
    let abs;
    try {
      abs = normalize(new URL(href, baseUrl).toString());
    } catch {
      return;
    }
    if (abs && abs.startsWith(origin) && !/\.(pdf|jpg|jpeg|png|gif|zip|mp4|css|js)(\?|$)/i.test(abs)) {
      links.add(abs);
    }
  });
  return links;
}

async function fetchHtml(url) {
  // Node's global fetch follows redirects by default (undici v7 dropped the
  // maxRedirections option on request()).
  const res = await fetch(url, {
    method: "GET",
    headers: { "user-agent": "WebsiteChatbot/0.1 (+ingestion crawler)" },
    redirect: "follow",
  });
  if (!res.ok) return null;
  const type = res.headers.get("content-type") || "";
  if (!type.includes("text/html")) return null;
  return res.text();
}

/**
 * Crawl same-domain pages starting from `startUrl`.
 * @returns {Promise<Array<{url, title, text}>>}
 */
async function crawlWithCheerio(startUrl, maxPages) {
  const start = normalize(startUrl);
  if (!start) throw new Error(`Invalid start URL: ${startUrl}`);
  const origin = new URL(start).origin;

  const seen = new Set([start]);
  const queue = [start];
  const pages = [];

  while (queue.length && pages.length < maxPages) {
    const url = queue.shift();
    let html;
    try {
      html = await fetchHtml(url);
    } catch (e) {
      console.warn(`skip ${url}: ${e.message}`);
      continue;
    }
    if (!html) continue;

    const { title, text } = extractText(html);
    if (text && text.length > 200) pages.push({ url, title, text });

    const $ = cheerio.load(html);
    for (const link of collectLinks($, url, origin)) {
      if (!seen.has(link) && seen.size < maxPages * 4) {
        seen.add(link);
        queue.push(link);
      }
    }
  }

  return pages;
}

/** Crawl via Firecrawl (JS-rendered sites). */
async function crawlWithFirecrawl(startUrl, maxPages) {
  const { statusCode, body } = await request("https://api.firecrawl.dev/v1/crawl", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env.FIRECRAWL_API_KEY}`,
    },
    body: JSON.stringify({
      url: startUrl,
      limit: maxPages,
      scrapeOptions: { formats: ["markdown"] },
    }),
  });
  const json = await body.json();
  if (statusCode >= 400) {
    throw new Error(`Firecrawl error ${statusCode}: ${JSON.stringify(json)}`);
  }
  // Firecrawl returns a job; for simplicity we expect synchronous data here.
  const data = json.data || [];
  return data.map((d) => ({
    url: d.metadata?.sourceURL || startUrl,
    title: d.metadata?.title || "",
    text: d.markdown || d.content || "",
  }));
}

export async function crawlSite(startUrl, maxPages = DEFAULT_MAX_PAGES) {
  if (process.env.FIRECRAWL_API_KEY) {
    return crawlWithFirecrawl(startUrl, maxPages);
  }
  return crawlWithCheerio(startUrl, maxPages);
}
