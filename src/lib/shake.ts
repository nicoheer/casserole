import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { shakeDetector } from "./shakeDetector.ts";

// Schütteln funktioniert auf Handys mit Bewegungssensor. iPhones und neuere Browser verlangen dafür
// eine Erlaubnis, und die Frage erscheint nur direkt nach einem Tippen.
type Motion = { requestPermission?: () => Promise<"granted" | "denied"> };
const Sensor = (globalThis as { DeviceMotionEvent?: Motion }).DeviceMotionEvent;
export const canShake = !!Sensor && matchMedia("(pointer: coarse)").matches;
const asks = typeof Sensor?.requestPermission === "function";

const STORE = "casserole.schuetteln";
let on = false;
/** Noch nie gefragt: Dann weist die Übersicht einmal darauf hin */
let open = false;
try {
  open = canShake && asks && localStorage.getItem(STORE) === null;
  // Wo es keine Erlaubnis braucht, geht es von Anfang an
  on = canShake && (localStorage.getItem(STORE) ?? (asks ? "aus" : "an")) === "an";
} catch { /* gesperrt: dann aus */ }
const listeners = new Set<() => void>();

function set(value: boolean) {
  on = value;
  open = false;
  try {
    localStorage.setItem(STORE, value ? "an" : "aus");
  } catch { /* gilt dann bis zum Neuladen */ }
  listeners.forEach((l) => l());
}

export const useShakeSetting = () => useSyncExternalStore((l) => {
  listeners.add(l);
  return () => listeners.delete(l);
}, () => on);

export const useShakeInvite = () => useSyncExternalStore((l) => {
  listeners.add(l);
  return () => listeners.delete(l);
}, () => open);

/** Nur direkt aus einem Tippen aufrufen. false: Das Gerät hat es verweigert. */
export async function switchShake(value: boolean): Promise<boolean> {
  if (value && asks) {
    try {
      if (await Sensor!.requestPermission!() !== "granted") return set(false), false;
    } catch {
      return set(false), false;
    }
  }
  set(value);
  return true;
}

export function useShake(onShake: () => void) {
  const active = useShakeSetting();
  const [allowed, setAllowed] = useState(!asks);
  const latest = useRef(onShake);
  latest.current = onShake;

  // Nach einem Neustart: Gilt die Erlaubnis noch, kommt sofort ein Ja. Sonst beim nächsten Tippen fragen.
  useEffect(() => {
    if (!active || allowed) return;
    let gone = false;
    const ask = () => Sensor!.requestPermission!().then((r) => !gone && (r === "granted" ? setAllowed(true) : set(false)));
    const onClick = () => void ask().catch(() => {});
    ask().catch(() => !gone && document.addEventListener("click", onClick, { once: true }));
    return () => {
      gone = true;
      document.removeEventListener("click", onClick);
    };
  }, [active, allowed]);

  useEffect(() => {
    if (!active || !allowed) return;
    const detect = shakeDetector();
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (a && document.visibilityState === "visible" && detect(a.x ?? 0, a.y ?? 0, a.z ?? 0, performance.now())) latest.current();
    };
    window.addEventListener("devicemotion", onMotion);
    return () => window.removeEventListener("devicemotion", onMotion);
  }, [active, allowed]);
}
