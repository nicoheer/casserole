import { androidApp } from "./androidApp.ts";

/** So lange dauert der Schlussfilm in index.html */
const FILM = 1100;
let film: HTMLElement | null = null;

/** Die Fassung der Android-App kann sich selbst in den Hintergrund legen (ab Fassung 2) */
export const canLeave = typeof androidApp?.leave === "function";

let timer: ReturnType<typeof setTimeout> | undefined;
let message = "";

/**
 * Schliesst Casserole auf Android: Die Hand legt den Deckel auf, danach erscheint wieder, was vorher offen war.
 * note: kurze Meldung, die auch über der anderen App noch zu lesen ist
 */
export function leaveApp(note = "") {
  if (!canLeave) return;
  message ||= note;
  // Nochmals Zurück gedrückt oder Animationen ausgeschaltet: nicht warten
  if (film || !window.casseroleStart || matchMedia("(prefers-reduced-motion: reduce)").matches) return go();
  film = window.casseroleStart.cloneNode(true) as HTMLElement;
  film.className = "schluss";
  document.body.append(film);
  timer = setTimeout(go, FILM);
}

function go() {
  clearTimeout(timer);
  androidApp!.leave!(message);
  message = "";
  // Erst wegräumen, wenn die App nicht mehr zu sehen ist
  timer = setTimeout(() => {
    film?.remove();
    film = null;
  }, 700);
}

if (androidApp) {
  // Zurück-Taste: zuerst das oberste Fenster schliessen, dann eine Seite zurück, zuletzt die App
  window.androidBack = () => {
    const top = [...document.querySelectorAll("dialog[open]")].at(-1);
    if (top && !film) {
      top.dispatchEvent(new Event("cancel", { cancelable: true }));
      return true;
    }
    if (history.state?.idx > 0 && !film) {
      history.back();
      return true;
    }
    leaveApp();
    return canLeave;
  };
}
