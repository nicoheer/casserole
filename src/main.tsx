import "@fontsource-variable/atkinson-hyperlegible-next";
import "@fontsource-variable/caveat";
import "@fontsource-variable/gabarito";
import "./styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./lib/install.ts";
import "./lib/report.ts";
import { findUrl } from "./lib/links.ts";

// Aus einer anderen App geteilt (Android): sw.js hat es entgegengenommen, die Seite «Erfassen» holt es ab.
// Früher installierte Fassungen schicken den Link noch als ?share_url=... oder im Text.
const params = new URLSearchParams(location.search);
if (params.has("app")) history.replaceState(null, "", location.pathname + location.hash); // Text aus der Android-App
if (params.has("geteilt")) history.replaceState(null, "", `${location.pathname}#/neu?geteilt`);
if (["share_url", "share_text", "share_title"].some((k) => params.has(k))) {
  const url = ["share_url", "share_text", "share_title"].map((k) => findUrl(params.get(k) ?? "")).find(Boolean);
  history.replaceState(null, "", `${location.pathname}#/neu${url ? `?url=${encodeURIComponent(url)}` : ""}`);
}

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
}

// Eine App auf dem Homescreen bleibt oft tagelang offen. Kommt sie wieder nach vorn und es gibt eine
// neue Fassung, lädt sie sich neu. Nie, während jemand etwas erfasst oder ein Fenster offen ist.
if (import.meta.env.PROD) {
  const current = document.querySelector<HTMLScriptElement>("script[type=module][src]")?.getAttribute("src");
  let last = Date.now();
  document.addEventListener("visibilitychange", async () => {
    if (document.visibilityState !== "visible" || Date.now() - last < 60000) return;
    last = Date.now();
    try {
      const html = await (await fetch(import.meta.env.BASE_URL, { cache: "no-cache" })).text();
      const busy = /^#\/(neu|rezept\/[^/]+\/bearbeiten)/.test(location.hash) || document.querySelector("dialog[open]");
      if (current && html.includes('<script type="module"') && !html.includes(current) && !busy) location.reload();
    } catch { /* offline: beim nächsten Mal */ }
  });
}

// Erst jetzt laden, damit der Router die bereinigte Adresse sieht
const { App } = await import("./App.tsx");
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
