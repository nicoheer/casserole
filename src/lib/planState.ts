import type { ShoppingState } from "./shoppingState.ts";

/** Wochenplan und Einkaufsliste. Beides gehört zusammen und wird zusammen geteilt. */
export type PlanState = ShoppingState & {
  /** Tag -> Rezepte, in der Reihenfolge, in der sie dazukamen */
  days: Record<string, string[]>;
};
export type ServerPlan = PlanState & {
  id: string;
  owner: string;
  members: { id: string; name: string }[];
};

/** Eine Änderung setzt genau einen Wert, null löscht ihn. Siehe change_plan() in der Datenbank. */
export type Op =
  /** id: Tag und Rezept, "2027-01-04 <rezept>" */
  | { k: "menu"; id: string; v: true | null }
  | { k: "done"; id: string; v: string | null }
  | { k: "recipe"; id: string; v: number | null }
  | { k: "extra"; id: string; v: { text: string; done: boolean } | null }
  | { k: "week"; id: ""; v: ShoppingState["week"] | null };
/** n: Nummer, damit nach dem Senden nur weg ist, was wirklich gesendet wurde */
export type Pending = Op & { n: number };

export const EMPTY_PLAN: ServerPlan = { id: "", owner: "", members: [], days: {}, recipes: {}, done: {}, extra: [] };

const MAPS = [["recipe", "recipes"], ["done", "done"]] as const;

/** Was sich zwischen zwei Ständen geändert hat */
export function diffPlan(a: PlanState, b: PlanState): Op[] {
  const ops: Op[] = [];
  for (const day of new Set([...Object.keys(a.days), ...Object.keys(b.days)])) {
    const from = a.days[day] ?? [], to = b.days[day] ?? [];
    for (const id of from) if (!to.includes(id)) ops.push({ k: "menu", id: `${day} ${id}`, v: null });
    for (const id of to) if (!from.includes(id)) ops.push({ k: "menu", id: `${day} ${id}`, v: true });
  }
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
    } else if (op.k === "menu") {
      const [day, id] = op.id.split(" ");
      const list = (next.days[day] ?? []).filter((x) => x !== id || op.v);
      if (op.v && !list.includes(id)) list.push(id);
      if (list.length) next.days[day] = list;
      else delete next.days[day];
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

/** Bis Ende 2026 gab es ein Menü pro Tag. Was noch so auf dem Gerät liegt, auch Ungesendetes, wird umgeschrieben. */
export function upgradePlan<T extends { server: ServerPlan; waiting: Pending[] }>(saved: T): T {
  const days = upgradeDays(saved.server.days);
  type Old = { k: string; id: string; v: string | null; n: number };
  const waiting = saved.waiting.flatMap((op): Pending[] => {
    const old = op as unknown as Old;
    if (old.k !== "day") return [op];
    const id = old.v ?? days[old.id]?.[0];
    return id ? [{ k: "menu", id: `${old.id} ${id}`, v: old.v ? true : null, n: old.n }] : [];
  });
  return { ...saved, server: { ...saved.server, days }, waiting };
}
export const upgradeDays = (days: Record<string, string | string[]>): PlanState["days"] =>
  Object.fromEntries(Object.entries(days).map(([d, v]) => [d, Array.isArray(v) ? v : [v]]));
