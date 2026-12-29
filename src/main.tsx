import "@fontsource-variable/atkinson-hyperlegible-next";
import "@fontsource-variable/gabarito";
import "./styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { findUrl } from "./lib/importer.ts";

// Aus einer anderen App geteilt (Android): Der Link kommt als ?share_url=... oder im Text an.
const params = new URLSearchParams(location.search);
if (["share_url", "share_text", "share_title"].some((k) => params.has(k))) {
  const url = ["share_url", "share_text", "share_title"].map((k) => findUrl(params.get(k) ?? "")).find(Boolean);
  history.replaceState(null, "", `${location.pathname}#/neu${url ? `?url=${encodeURIComponent(url)}` : ""}`);
}

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
}

// Erst jetzt laden, damit der Router die bereinigte Adresse sieht
const { App } = await import("./App.tsx");
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
