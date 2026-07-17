import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Build the widget as a single self-contained IIFE bundle (widget.js) with
// React bundled in and CSS injected via JS into a Shadow DOM at runtime.
export default defineConfig({
  plugins: [react()],
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  build: {
    lib: {
      entry: "src/embed.jsx",
      name: "WebsiteChatbot",
      formats: ["iife"],
      fileName: () => "widget.js",
    },
    outDir: "dist",
    emptyOutDir: true,
    // Everything in one file so the embed is a single <script src>.
    rollupOptions: {
      output: { inlineDynamicImports: true },
    },
  },
});
