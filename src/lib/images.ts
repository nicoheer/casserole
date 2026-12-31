import { useEffect, useState, useSyncExternalStore } from "react";
import { type Area, isWhole, WHOLE } from "./crop.ts";
import { guest } from "./guest.ts";
import { supabase } from "./supabase.ts";

const BUCKET = "recipe-images";
export const thumbPath = (path: string) => path.replace(/\.jpg$/, "_s.jpg");

// ---------------------------------------------------------------- Verkleinern

async function bitmapOf(src: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(src, { imageOrientation: "from-image" });
  } catch {
    throw new Error("image_unreadable");
  }
}

type Box = [number, number, number, number];

async function toJpeg(src: Blob, maxEdge: number, quality: number, box?: Box): Promise<Blob> {
  const bmp = await bitmapOf(src);
  const [y0, x0, y1, x1] = box ?? [0, 0, 1000, 1000];
  const sx = (x0 / 1000) * bmp.width;
  const sy = (y0 / 1000) * bmp.height;
  const sw = ((x1 - x0) / 1000) * bmp.width;
  const sh = ((y1 - y0) / 1000) * bmp.height;
  const scale = Math.min(1, maxEdge / Math.max(sw, sh));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((ok, fail) =>
    canvas.toBlob((b) => (b ? ok(b) : fail(new Error("image_unreadable"))), "image/jpeg", quality));
}

/** Gross genug, um Kleingedrucktes zu lesen */
export const forReading = (f: Blob) => toJpeg(f, 2200, 0.85);

/** Woraus ein Ausschnitt entstanden ist. So lässt er sich später wieder aus dem ganzen Foto wählen. */
const origins = new WeakMap<Blob, { source: Blob; area: Area }>();
export const originOf = (photo: Blob) => origins.get(photo) ?? { source: photo, area: WHOLE };
export const isCropped = (photo: Blob) => origins.has(photo);

export async function cropDish(f: Blob, box: Box): Promise<Blob> {
  const dish = await toJpeg(f, 1600, 0.88, box);
  const [y0, x0, y1, x1] = box.map((v) => v / 1000);
  origins.set(dish, { source: f, area: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } });
  return dish;
}

/** Von Hand gewählter Ausschnitt, gross genug zum Lesen. Das ganze Bild bleibt unverändert. */
export async function cropPhoto(source: Blob, a: Area): Promise<File> {
  const part = isWhole(a) ? source : await toJpeg(source, 2600, 0.92, [a.y * 1000, a.x * 1000, (a.y + a.h) * 1000, (a.x + a.w) * 1000]);
  const file = new File([part], "ausschnitt.jpg", { type: part.type });
  origins.set(file, { source, area: a });
  return file;
}

export async function toBase64(b: Blob): Promise<string> {
  const url = await new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(r.result as string);
    r.onerror = () => fail(r.error);
    r.readAsDataURL(b);
  });
  return url.slice(url.indexOf(",") + 1);
}

// ---------------------------------------------------------------- Noch nicht übertragen
// Bilder aus der Warteliste liegen erst auf dem Gerät. Sie bekommen einen eigenen Pfad und sind überall gleich zu brauchen.

const LOCAL = "wartet/";
const local = new Map<string, { blob: Blob; url: string }>();
const localOf = (path: string) => local.get(path.replace(/_s\.jpg$/, ".jpg"));

export function localImage(id: string, blob: Blob): string {
  const path = `${LOCAL}${id}.jpg`;
  if (!local.has(path)) local.set(path, { blob, url: URL.createObjectURL(blob) });
  return path;
}

// ---------------------------------------------------------------- Speichern

/** Lädt Bild und Vorschau hoch und gibt den Pfad zurück */
export async function uploadImage(recipeId: string, src: Blob): Promise<string> {
  const path = `${recipeId}/${crypto.randomUUID()}.jpg`;
  const [full, thumb] = await Promise.all([toJpeg(src, 1600, 0.82), toJpeg(src, 560, 0.8)]);
  for (const [p, blob] of [[thumbPath(path), thumb], [path, full]] as const) {
    const { error } = await supabase.storage.from(BUCKET)
      .upload(p, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
    if (error) throw error;
  }
  return path;
}

export async function removeImages(stored: string[]) {
  const paths = stored.filter((p) => !p.startsWith(LOCAL));
  if (!paths.length) return;
  const all = paths.flatMap((p) => [p, thumbPath(p)]);
  for (let i = 0; i < all.length; i += 200) {
    const { error } = await supabase.storage.from(BUCKET).remove(all.slice(i, i + 200));
    if (error) console.warn("Bild nicht gelöscht", error);
  }
}

// ---------------------------------------------------------------- Anzeigen
// Die Bilder sind privat. Zum Anzeigen braucht es zeitlich begrenzte Adressen. Wir merken sie uns,
// damit der Browser dasselbe Bild nicht jedes Mal neu lädt.

const STORE = "casserole.images";
const DAYS = 7;
type Signed = Record<string, { u: string; x: number }>;

let signed: Signed = {};
try {
  // Ohne Konto zeigen die Adressen auf das Gerät selbst und gelten nur bis zum Neuladen
  if (!guest) signed = JSON.parse(localStorage.getItem(STORE) ?? "{}");
} catch { /* Speicher nicht verfügbar */ }

const listeners = new Set<() => void>();
const pending = new Set<string>();
let timer: ReturnType<typeof setTimeout> | undefined;

async function flush() {
  timer = undefined;
  const paths = [...pending].slice(0, 200);
  if (!paths.length) return;
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(paths, DAYS * 86400);
  paths.forEach((p) => pending.delete(p));
  const now = Date.now();
  for (const [p, s] of Object.entries(signed)) if (s.x < now) delete signed[p];
  for (const d of data ?? []) {
    if (d.path && d.signedUrl) signed[d.path] = { u: d.signedUrl, x: now + (DAYS - 1) * 86400000 };
  }
  try {
    if (!guest) localStorage.setItem(STORE, JSON.stringify(signed));
  } catch { /* voll oder gesperrt */ }
  listeners.forEach((l) => l());
  if (pending.size) timer ??= setTimeout(flush, 0);
}

export function forgetImages() {
  signed = {};
  try {
    localStorage.removeItem(STORE);
  } catch { /* egal */ }
}

export function useImage(path: string | null): string | null {
  const url = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => (path?.startsWith(LOCAL) ? localOf(path)?.url ?? null : path && signed[path] && signed[path].x > Date.now() ? signed[path].u : null),
  );
  useEffect(() => {
    if (path && !url && !path.startsWith(LOCAL)) {
      pending.add(path);
      timer ??= setTimeout(flush, 20);
    }
  }, [path, url]);
  return url;
}

export function useObjectUrl(blob: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return setUrl(null);
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

/** Das gespeicherte Bild, wie es ist. null, wenn es sich nicht laden lässt. */
export async function downloadImage(path: string): Promise<Blob | null> {
  if (path.startsWith(LOCAL)) return localOf(path)?.blob ?? null;
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error) console.warn("Bild lässt sich nicht laden", error);
  return data;
}

/** Rezeptfoto in fester Form, für den Druck. null, wenn es sich nicht laden lässt. */
export async function printPhoto(path: string, ratio: number): Promise<Uint8Array | null> {
  try {
    const data = await downloadImage(path);
    if (!data) return null;
    const bmp = await bitmapOf(data);
    const actual = bmp.width / bmp.height;
    bmp.close();
    // Mitte behalten, überstehende Ränder weg
    const x = actual > ratio ? (1 - ratio / actual) * 500 : 0;
    const y = actual < ratio ? (1 - actual / ratio) * 500 : 0;
    const jpeg = await toJpeg(data, 1400, 0.82, [y, x, 1000 - y, 1000 - x]);
    return new Uint8Array(await jpeg.arrayBuffer());
  } catch (e) {
    console.warn("Foto fehlt im PDF", e);
    return null;
  }
}
