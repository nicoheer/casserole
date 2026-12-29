import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Auf GitHub Pages liegt die App unter /casserole/. Für eine eigene Domain: BASE_PATH=/
export default defineConfig({
  base: process.env.BASE_PATH ?? "/casserole/",
  plugins: [react()],
  build: { target: "es2022" },
});
