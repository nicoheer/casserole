import { androidApp, takeFromApp } from "./androidApp.ts";
import { findUrl, instagramUrl } from "./links.ts";

/** Was eine andere App an Casserole weitergibt. Den Zwischenspeicher füllt sw.js. */
export type Shared = { text: string; photos: File[] };
const CACHE = "casserole-geteilt";

/**
 * Das Geteilte aus der Adresse, zum Beispiel ?teilen=https://...
 * Der Kurzbefehl auf dem iPhone hängt den Link unverändert an, darum gilt alles nach teilen=.
 */
export function sharedFromSearch(search: string): string | null {
  const raw = search.match(/[?&]teilen=([\s\S]*)$/)?.[1];
  if (raw === undefined) return new URLSearchParams(search).get("url");
  if (/^https?:\/\//i.test(raw)) return raw;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/** Legt etwas zum Abholen bereit, gleich wie sw.js */
export async function putShared(text: string, photos: File[]) {
  await caches.delete(CACHE);
  const cache = await caches.open(CACHE);
  await Promise.all(photos.map((f, i) => cache.put(`bild-${i}`, new Response(f, { headers: { "content-type": f.type } }))));
  await cache.put("text", new Response(JSON.stringify({ text, photos: photos.length })));
}

/** Holt Geteiltes einmal ab und räumt es weg */
export async function takeShared(): Promise<Shared | null> {
  if (androidApp) return takeFromApp(androidApp);
  const cache = await caches.open(CACHE);
  const answer = await cache.match("text");
  if (!answer) return null;
  const { text, photos } = await answer.json() as { text: string; photos: number };
  const files: File[] = [];
  for (let i = 0; i < photos; i++) {
    const blob = await (await cache.match(`bild-${i}`))?.blob();
    if (blob) files.push(new File([blob], `bild-${i}`, { type: blob.type }));
  }
  await caches.delete(CACHE);
  return { text, photos: files };
}

/** Nur ein Link, oder steht der Rezepttext gleich dabei? marked: Jemand hat den Text selbst markiert. */
export function sortShared(text: string, marked = false): { way: "text" | "insta" | "link" | "none"; link: string } {
  const link = instagramUrl(text) ?? findUrl(text) ?? "";
  const rest = text.replace(/https?:\/\/\S+/gi, " ").trim();
  // Zutaten und Schritte brauchen Platz. Ein Seitentitel oder «Schau mal» ist kürzer oder hat keine Zeilen.
  if (marked && rest) return { way: "text", link };
  if (rest.length >= 120 && (rest.includes("\n") || rest.length >= 300 || !link)) return { way: "text", link };
  if (!link) return { way: rest ? "text" : "none", link };
  return { way: instagramUrl(link) ? "insta" : "link", link };
}
