import { supabase } from "./supabase.ts";

/**
 * Meldet Fehler der App an die eigene Datenbank: Fehlertext, Ansicht, Fassung und Browser.
 * Keine Rezepte, keine Eingaben, keine Nummern aus der Adresse.
 */
const sent = new Set<string>();
const NOISE = /failed to fetch|networkerror|load failed|aborterror|the operation was aborted|resizeobserver|notallowederror|extension:\/\//i;
const version = document.querySelector<HTMLScriptElement>("script[type=module][src]")?.src.match(/([\w-]+)\.js/)?.[1] ?? "dev";
export const placeOf = (hash: string) => (hash.replace(/^#/, "").split("?")[0] || "/")
  .replace(/^\/einladung\/.*/, "/einladung").replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, "…");

export function report(e: unknown) {
  const err = e as { name?: string; message?: string; stack?: string } | null;
  const message = [err?.message ?? String(e), ...(err?.stack ?? "").split("\n").filter((l) => /\.js|\.tsx?/.test(l)).slice(0, 4).map((l) => l.trim())].join(" | ").slice(0, 1000);
  if (!navigator.onLine || NOISE.test(`${err?.name} ${message}`) || sent.has(message) || sent.size >= 10) return;
  sent.add(message);
  void supabase.auth.getSession().then(({ data }) => {
    if (data.session) return supabase.rpc("report_error", { p_message: message, p_place: placeOf(location.hash), p_version: version, p_agent: navigator.userAgent });
  }).then(undefined, () => {});
}

window.addEventListener("error", (e) => e.error && report(e.error));
window.addEventListener("unhandledrejection", (e) => report(e.reason));
