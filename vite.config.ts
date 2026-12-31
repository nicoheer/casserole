import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

const empty = fileURLToPath(new URL("src/lib/leer.ts", import.meta.url));

/**
 * Legt fest, woher die fertige Seite etwas laden darf (Content Security Policy). GitHub Pages kann keine Kopfzeilen
 * setzen, darum steht es im HTML. Eingeschleuster Code läuft so nicht: Eingebettete Skripte gelten nur mit Prüfsumme.
 */
const csp = (api: string): Plugin => ({
  name: "csp",
  apply: "build",
  transformIndexHtml: {
    order: "post",
    handler(html) {
      const hashes = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)]
        .map((m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
      const rules = [
        "default-src 'none'", `script-src 'self' ${hashes.join(" ")}`, "style-src 'self' 'unsafe-inline'", "font-src 'self' data:",
        `img-src 'self' data: blob: ${api}`, "media-src 'self' blob:", `connect-src 'self' blob: data: ${api} ${api.replace(/^http/, "ws")}`,
        "worker-src 'self'", "manifest-src 'self'", "base-uri 'none'", "form-action 'self'",
      ].join("; ");
      return html.replace(/<meta charset[^>]*>/i, (m) => `${m}\n    <meta http-equiv="Content-Security-Policy" content="${rules}" />`);
    },
  },
});

// Auf GitHub Pages liegt die App unter /casserole/. Für eine eigene Domain: BASE_PATH=/
export default defineConfig(({ mode }) => ({
  base: process.env.BASE_PATH ?? "/casserole/",
  plugins: [react(), csp(loadEnv(mode, process.cwd(), "VITE_").VITE_SUPABASE_URL)],
  resolve: { alias: { html2canvas: empty, canvg: empty, dompurify: empty } },
  build: { target: "es2022" },
}));
