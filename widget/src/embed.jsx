// Bootstrap: find our <script> tag, read its data-* config, create a host
// element with a Shadow DOM, inject styles, and mount the React widget inside.
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { styles } from "./styles.js";

function currentScript() {
  return (
    document.currentScript ||
    document.querySelector('script[src*="widget.js"]') ||
    document.querySelector("script[data-chatbot]") || // dev harness
    null
  );
}

function boot() {
  const script = currentScript();
  const ds = (script && script.dataset) || {};

  // Config from data-* attributes (with sensible defaults).
  const siteId = ds.bot || "default";
  const accent = ds.color || "#4f46e5";
  const title = ds.title || "Chat with us";
  const greeting = ds.greeting || "Hi! 👋 Ask me anything about our product, or request a demo.";

  // API base: explicit data-api, else the origin the script was served from.
  let apiBase = ds.api;
  if (!apiBase && script && script.src) {
    try {
      apiBase = new URL(script.src).origin;
    } catch {
      apiBase = "";
    }
  }
  apiBase = apiBase || "";

  // Host element + Shadow DOM isolates us from the page's CSS.
  const host = document.createElement("div");
  host.id = "website-chatbot-root";
  document.body.appendChild(host);
  const shadow = host.attachShadow({ mode: "open" });

  const styleEl = document.createElement("style");
  styleEl.textContent = `:host{--accent:${accent};}\n${styles}`;
  shadow.appendChild(styleEl);

  const mount = document.createElement("div");
  shadow.appendChild(mount);

  createRoot(mount).render(
    <App apiBase={apiBase} siteId={siteId} greeting={greeting} title={title} />
  );
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
