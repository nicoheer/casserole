import type { Shared } from "./shared.ts";

/** Brücke zur Android-App, siehe android/src/.../MainActivity.java. Im Browser gibt es sie nicht. */
type Bridge = {
  sharedText(): string; sharedImages(): number; sharedImage(n: number): string; sharedDone(): void;
  saveStart(name: string, type: string): boolean; saveChunk(base64: string): boolean; saveEnd(send: boolean): boolean;
  share(text: string): boolean; awake(on: boolean): void;
};
declare global {
  interface Window { CasseroleAndroid?: Bridge; androidBack?: () => boolean; androidShared?: () => void }
}
export const androidApp = globalThis.window?.CasseroleAndroid;

/** Was aus dem Teilen-Menü kam. Einmal abholen, danach ist es weg. */
export async function takeFromApp(app: Bridge): Promise<Shared> {
  const text = app.sharedText();
  const photos: File[] = [];
  for (let i = 0, n = app.sharedImages(); i < n; i++) {
    const [type, data] = app.sharedImage(i).split(",");
    if (data) photos.push(new File([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], `bild-${i}`, { type }));
    await new Promise((ok) => setTimeout(ok)); // zwischen grossen Bildern die Anzeige nicht blockieren
  }
  app.sharedDone();
  return { text, photos };
}

async function toApp(app: Bridge, file: File, send: boolean) {
  const data = new Uint8Array(await file.arrayBuffer());
  let ok = app.saveStart(file.name, file.type);
  const step = 0x60000; // durch 3 teilbar, damit sich die Stücke einzeln lesen lassen
  for (let i = 0; ok && i < data.length; i += step) {
    let s = "";
    for (let j = i; j < Math.min(i + step, data.length); j += 0x8000) s += String.fromCharCode(...data.subarray(j, Math.min(j + 0x8000, i + step, data.length)));
    ok = app.saveChunk(btoa(s));
  }
  if (!ok || !app.saveEnd(send)) throw new Error("save_failed");
}

/** Speichert eine Datei: in der Android-App in «Downloads», sonst über den Browser. true: Meldung nötig */
export async function saveFile(file: File): Promise<boolean> {
  if (androidApp) {
    await toApp(androidApp, file, false);
    return true;
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return false;
}

export const canSendFile = (file: File) => !!androidApp || !!navigator.canShare?.({ files: [file] });
export const sendFile = (file: File) => (androidApp ? toApp(androidApp, file, true) : navigator.share({ files: [file] }));

/** Teilen-Menü für Text. false: gibt es hier nicht */
export async function sendText(text: string, more: { title?: string; url?: string } = {}): Promise<boolean> {
  if (androidApp) return androidApp.share([text, more.url].filter(Boolean).join(" "));
  if (!navigator.share) return false;
  try {
    await navigator.share({ text, ...more });
    return true;
  } catch (e) {
    return (e as Error).name === "AbortError";
  }
}

if (androidApp) {
  // Zurück-Taste: zuerst das oberste Fenster schliessen, dann eine Seite zurück
  window.androidBack = () => {
    const top = [...document.querySelectorAll("dialog[open]")].at(-1);
    if (top) {
      top.dispatchEvent(new Event("cancel", { cancelable: true }));
      return true;
    }
    if (!(history.state?.idx > 0)) return false;
    history.back();
    return true;
  };
}
