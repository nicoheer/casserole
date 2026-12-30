import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const empty = fileURLToPath(new URL("src/lib/leer.ts", import.meta.url));

// Auf GitHub Pages liegt die App unter /casserole/. Für eine eigene Domain: BASE_PATH=/
export default defineConfig({
  base: process.env.BASE_PATH ?? "/casserole/",
  plugins: [react()],
  resolve: { alias: { html2canvas: empty, canvg: empty, dompurify: empty } },
  build: { target: "es2022" },
});
