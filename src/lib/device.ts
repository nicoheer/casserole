import { useSyncExternalStore } from "react";

/**
 * Kleiner Speicher auf dem Gerät, pro Person. Geht ohne Empfang und meldet Änderungen
 * an alle offenen Ansichten, auch in anderen Fenstern.
 */
export function deviceStore<T>(key: string, empty: T, valid: (v: Partial<T>) => boolean) {
  type Saved = { userId: string; value: T };
  const listeners = new Set<() => void>();
  const tell = () => listeners.forEach((l) => l());
  const read = (): Saved | null => {
    try {
      const s = JSON.parse(localStorage.getItem(key) ?? "null");
      // Bis zur ersten Fassung mit Wochenplan hiess das Feld "list"
      const value = s?.value ?? s?.list;
      return s?.userId && value && valid(value) ? { userId: s.userId, value } : null;
    } catch {
      return null;
    }
  };
  let saved = read();
  window.addEventListener("storage", (e) => {
    if (e.key !== key && e.key !== null) return;
    saved = read();
    tell();
  });
  const get = (userId: string) => (saved?.userId === userId ? saved.value : empty);
  return {
    get,
    use(userId: string): T {
      useSyncExternalStore((l) => {
        listeners.add(l);
        return () => listeners.delete(l);
      }, () => saved);
      return get(userId);
    },
    change(userId: string, fn: (v: T) => T) {
      saved = { userId, value: fn(get(userId)) };
      try {
        localStorage.setItem(key, JSON.stringify(saved));
      } catch { /* voll oder gesperrt: gilt dann bis zum Neuladen */ }
      tell();
    },
    forget() {
      saved = null;
      try {
        localStorage.removeItem(key);
      } catch { /* egal */ }
      tell();
    },
  };
}
