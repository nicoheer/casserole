import { useSyncExternalStore } from "react";
import type { RecipeFields } from "./types.ts";

/**
 * Warteliste für Änderungen ohne Empfang. Liegt in IndexedDB, weil auch Bilder darin stehen.
 * Pro Rezept und Art gibt es höchstens einen Eintrag: Die neuste Änderung ersetzt die ältere.
 */
export type RecipeSave = {
  rid: string; isNew: boolean; fields: RecipeFields; image: Blob | null; dropImage: boolean; basedOn?: string; cookbookIds: string[];
};
export type Waiting = { key: string; userId: string; at: number } & (
  | { kind: "recipe"; save: RecipeSave }
  | { kind: "rating"; recipeId: string; value: number | null }
);

const NAME = "casserole-warten";
const db = (): Promise<IDBDatabase> => new Promise((ok, fail) => {
  const open = indexedDB.open(NAME, 1);
  open.onupgradeneeded = () => open.result.createObjectStore("w", { keyPath: "key" });
  open.onsuccess = () => ok(open.result);
  open.onerror = () => fail(open.error);
});
async function work<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  try {
    return await new Promise((ok, fail) => {
      const tx = d.transaction("w", mode);
      const req = fn(tx.objectStore("w"));
      tx.oncomplete = () => ok(req.result);
      tx.onerror = tx.onabort = () => fail(tx.error);
    });
  } finally {
    d.close();
  }
}

let items: Waiting[] = [];
const listeners = new Set<() => void>();
async function reload() {
  try {
    items = (await work<Waiting[]>("readonly", (s) => s.getAll())).sort((a, b) => a.at - b.at);
  } catch { /* gesperrt: dann ohne Warteliste */ }
  listeners.forEach((l) => l());
}
const first = reload();
// Andere Fenster derselben App
const channel = "BroadcastChannel" in window ? new BroadcastChannel(NAME) : null;
if (channel) channel.onmessage = () => void reload();
const changed = async () => {
  await reload();
  channel?.postMessage(1);
};

const cache = new Map<string, { from: Waiting[]; mine: Waiting[] }>();
function mineOf(userId: string) {
  const c = cache.get(userId);
  if (c?.from === items) return c.mine;
  const mine = items.filter((w) => w.userId === userId);
  cache.set(userId, { from: items, mine });
  return mine;
}

export const outbox = {
  use: (userId: string) => useSyncExternalStore((l) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  }, () => mineOf(userId)),
  async list(userId: string) {
    await first;
    return mineOf(userId);
  },
  async put(w: Waiting) {
    await work("readwrite", (s) => s.put(w));
    await changed();
  },
  /** Nur entfernen, wenn inzwischen nichts Neueres dazukam */
  async done(w: Waiting): Promise<boolean> {
    const now = await work<Waiting | undefined>("readonly", (s) => s.get(w.key));
    if (now && now.at !== w.at) return false;
    await work("readwrite", (s) => s.delete(w.key));
    await changed();
    return true;
  },
  async forget() {
    try {
      await work("readwrite", (s) => s.clear());
    } catch { /* egal */ }
    await changed();
  },
};
