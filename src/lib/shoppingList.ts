import { useMemo, useSyncExternalStore } from "react";

/** Die Liste bleibt auf dem Gerät. So geht sie auch im Laden ohne Empfang. */
export type ShoppingState = {
  /** Rezept -> Faktor zur ursprünglichen Menge */
  recipes: Record<string, number>;
  /** Abgehakt -> Menge beim Abhaken. Ändert sich die Menge, gilt der Haken nicht mehr. */
  done: Record<string, string>;
  extra: { id: string; text: string; done: boolean }[];
};
const STORE = "casserole.einkauf";
const EMPTY: ShoppingState = { recipes: {}, done: {}, extra: [] };

let saved: { userId: string; list: ShoppingState } | null = read();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

function read() {
  try {
    const s = JSON.parse(localStorage.getItem(STORE) ?? "null");
    return s?.userId && s.list?.recipes && s.list.done && Array.isArray(s.list.extra) ? s : null;
  } catch {
    return null;
  }
}
window.addEventListener("storage", (e) => {
  if (e.key !== STORE && e.key !== null) return;
  saved = read();
  tell();
});

export function forgetShopping() {
  saved = null;
  try {
    localStorage.removeItem(STORE);
  } catch { /* egal */ }
  tell();
}

export function useShopping(userId: string) {
  const current = useSyncExternalStore((l) => {
    listeners.add(l);
    return () => listeners.delete(l);
  }, () => saved);
  const list = current?.userId === userId ? current.list : EMPTY;
  const actions = useMemo(() => {
    const change = (fn: (s: ShoppingState) => ShoppingState) => {
      saved = { userId, list: fn(saved?.userId === userId ? saved.list : EMPTY) };
      try {
        localStorage.setItem(STORE, JSON.stringify(saved));
      } catch { /* voll oder gesperrt: gilt dann bis zum Neuladen */ }
      tell();
    };
    return {
      /** Neue kommen mit der ursprünglichen Menge dazu, bestehende behalten ihre */
      setRecipes: (ids: Iterable<string>) =>
        change((s) => ({ ...s, recipes: Object.fromEntries([...ids].map((id) => [id, s.recipes[id] ?? 1])) })),
      setFactor: (id: string, factor: number) => change((s) => ({ ...s, recipes: { ...s.recipes, [id]: factor } })),
      removeRecipe: (id: string) => change((s) => ({ ...s, recipes: Object.fromEntries(Object.entries(s.recipes).filter(([x]) => x !== id)) })),
      setDone: (key: string, amount: string | null) => change((s) => {
        const { [key]: _, ...done } = s.done;
        return { ...s, done: amount === null ? done : { ...done, [key]: amount } };
      }),
      addExtra: (text: string) => change((s) => ({ ...s, extra: [...s.extra, { id: crypto.randomUUID(), text, done: false }] })),
      toggleExtra: (id: string) => change((s) => ({ ...s, extra: s.extra.map((e) => (e.id === id ? { ...e, done: !e.done } : e)) })),
      clear: () => change(() => EMPTY),
    };
  }, [userId]);
  return { ...list, ...actions, empty: !Object.keys(list.recipes).length && !list.extra.length };
}
