import type { ShoppingState } from "./shoppingState.ts";

/** Wochenplan und Einkaufsliste. Beides gehört zusammen und wird zusammen geteilt. */
export type PlanState = ShoppingState & {
  /** Tag -> Rezept */
  days: Record<string, string>;
};
export type ServerPlan = PlanState & {
  id: string;
  owner: string;
  members: { id: string; name: string }[];
};

/** Eine Änderung setzt genau einen Wert, null löscht ihn. Siehe change_plan() in der Datenbank. */
export type Op =
  | { k: "day" | "done"; id: string; v: string | null }
  | { k: "recipe"; id: string; v: number | null }
  | { k: "extra"; id: string; v: { text: string; done: boolean } | null }
  | { k: "week"; id: ""; v: ShoppingState["week"] | null };
/** n: Nummer, damit nach dem Senden nur weg ist, was wirklich gesendet wurde */
export type Pending = Op & { n: number };

export const EMPTY_PLAN: ServerPlan = { id: "", owner: "", members: [], days: {}, recipes: {}, done: {}, extra: [] };

const MAPS = [["day", "days"], ["recipe", "recipes"], ["done", "done"]] as const;

/** Was sich zwischen zwei Ständen geändert hat */
export function diffPlan(a: PlanState, b: PlanState): Op[] {
  const ops: Op[] = [];
  for (const [k, field] of MAPS) {
    const from = a[field] as Record<string, string | number>;
    const to = b[field] as Record<string, string | number>;
    for (const id of new Set([...Object.keys(from), ...Object.keys(to)])) {
      if (from[id] !== to[id]) ops.push({ k, id, v: to[id] ?? null } as Op);
    }
  }
  const before = new Map(a.extra.map((e) => [e.id, e]));
  for (const { id, text, done } of b.extra) {
    const old = before.get(id);
    if (old?.text !== text || old.done !== done) ops.push({ k: "extra", id, v: { text, done } });
    before.delete(id);
  }
  for (const id of before.keys()) ops.push({ k: "extra", id, v: null });
  if (JSON.stringify(a.week ?? null) !== JSON.stringify(b.week ?? null)) ops.push({ k: "week", id: "", v: b.week ?? null });
  return ops;
}

/** Legt noch nicht Gesendetes über den Stand vom Server */
export function applyOps<T extends PlanState>(state: T, ops: Op[]): T {
  if (!ops.length) return state;
  const next = { ...state, days: { ...state.days }, recipes: { ...state.recipes }, done: { ...state.done }, extra: [...state.extra] };
  for (const op of ops) {
    if (op.k === "week") {
      if (op.v) next.week = op.v;
      else delete next.week;
    } else if (op.k === "extra") {
      const at = next.extra.findIndex((e) => e.id === op.id);
      if (!op.v) next.extra = next.extra.filter((e) => e.id !== op.id);
      else if (at < 0) next.extra.push({ id: op.id, ...op.v });
      else next.extra[at] = { id: op.id, ...op.v };
    } else {
      const map = next[MAPS.find(([k]) => k === op.k)![1]] as Record<string, string | number>;
      if (op.v === null) delete map[op.id];
      else map[op.id] = op.v;
    }
  }
  return next;
}

/** Neue Änderungen zu den wartenden. Für jeden Wert zählt nur die letzte. */
export function addOps(waiting: Pending[], ops: Op[]): Pending[] {
  let n = waiting.reduce((max, o) => Math.max(max, o.n), 0);
  const fresh = ops.map((o) => ({ ...o, n: ++n }));
  const replaced = new Set(fresh.map((o) => `${o.k} ${o.id}`));
  return [...waiting.filter((o) => !replaced.has(`${o.k} ${o.id}`)), ...fresh];
}
