import { useMemo } from "react";
import { deviceStore } from "./device.ts";
import { addOps, applyOps, diffPlan, EMPTY_PLAN, type Pending, type PlanState, type ServerPlan, upgradeDays, upgradePlan } from "./planState.ts";
import type { ShoppingState } from "./shoppingState.ts";
import { supabase } from "./supabase.ts";

// Wochenplan und Einkaufsliste liegen in der Datenbank und als Kopie auf dem Gerät. Jede Änderung gilt sofort,
// wartet auf dem Gerät und geht zum Server, sobald es Empfang gibt. So lässt sich auch im Untergeschoss abhaken.
type Saved = { server: ServerPlan; waiting: Pending[] };
const store = deviceStore<Saved>("casserole.plan", { server: EMPTY_PLAN, waiting: [] }, (v) => !!v.server?.days && Array.isArray(v.waiting), upgradePlan);

// Bis Ende 2026 lagen beide nur auf dem Gerät
const OLD_WEEK = "casserole.woche";
const OLD_LIST = "casserole.einkauf";

export function forgetPlan() {
  store.forget();
  try {
    localStorage.removeItem(OLD_WEEK);
    localStorage.removeItem(OLD_LIST);
  } catch { /* egal */ }
}

export function usePlanState(userId: string): ServerPlan & { waiting: number } {
  const saved = store.use(userId);
  return useMemo(() => ({ ...applyOps(saved.server, saved.waiting), waiting: saved.waiting.length }), [saved]);
}

export function changePlan(userId: string, fn: (p: PlanState) => PlanState) {
  store.change(userId, (s) => {
    const now = applyOps(s.server, s.waiting);
    return { ...s, waiting: addOps(s.waiting, diffPlan(now, fn(now))) };
  });
  void syncPlan(userId);
}

type Raw = Omit<ServerPlan, "week" | "days"> & { week: ShoppingState["week"] | null; menus?: ServerPlan["days"]; days?: Record<string, string> };
const clean = ({ id, owner, members, days, menus, recipes, done, extra, week }: Raw): ServerPlan =>
  ({ id, owner, members, days: menus ?? Object.fromEntries(Object.entries(days ?? {}).map(([day, recipe]) => [day, [recipe]])), recipes, done, extra, ...(week ? { week } : {}) });

/** Übernimmt, was vor dem Abgleich nur auf diesem Gerät lag */
function adopt(userId: string) {
  const read = (key: string) => {
    try {
      const s = JSON.parse(localStorage.getItem(key) ?? "null");
      localStorage.removeItem(key);
      return s?.userId === userId ? s.value ?? s.list ?? null : null;
    } catch {
      return null;
    }
  };
  const week = read(OLD_WEEK) as { days?: Record<string, string> } | null;
  const list = read(OLD_LIST) as ShoppingState | null;
  if (!week?.days && !list?.recipes) return;
  store.change(userId, (s) => {
    const now = applyOps(s.server, s.waiting);
    const next: PlanState = {
      ...now,
      days: { ...upgradeDays(week?.days ?? {}), ...now.days },
      ...(list?.recipes ? {
        recipes: { ...list.recipes, ...now.recipes }, done: { ...list.done, ...now.done },
        extra: [...now.extra, ...(list.extra ?? []).filter((e) => !now.extra.some((x) => x.id === e.id))],
        ...(now.week ?? list.week ? { week: now.week ?? list.week } : {}),
      } : {}),
    };
    return { ...s, waiting: addOps(s.waiting, diffPlan(now, next)) };
  });
}

let running: Promise<void> | null = null;
let again = false;

/** Sendet Wartendes und holt den neusten Stand. Ohne Empfang bleibt alles liegen bis zum nächsten Mal. */
export function syncPlan(userId: string): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        const { server, waiting } = store.get(userId);
        const send = server.id ? waiting : [];
        const { data, error, status } = send.length
          ? await supabase.rpc("change_plan", { p_plan: server.id, p_ops: send.map(({ n: _, ...op }) => op) })
          : await supabase.rpc("my_plan");
        const { data: auth } = await supabase.auth.getSession();
        if (auth.session?.user.id !== userId) return; // inzwischen abgemeldet
        if (error) {
          // Kein Empfang, Anmeldung läuft gerade ab oder Server überlastet: später nochmals
          if (!status || status === 401 || status === 408 || status === 429 || status >= 500 || !send.length) return;
          // Der Server will es nicht, zum Beispiel weil man nicht mehr in diesem Plan ist. Nochmals senden hilft nicht.
          console.warn("Planänderung abgelehnt", error);
          store.change(userId, (s) => ({ ...s, waiting: without(s.waiting, send) }));
          again = true;
          continue;
        }
        const fresh = clean(data as Raw);
        const first = !server.id;
        store.change(userId, (s) => ({
          server: fresh,
          // In einen anderen Plan gewechselt: Was für den alten gedacht war, gehört nicht in den neuen
          waiting: first || fresh.id === server.id ? without(s.waiting, send) : [],
        }));
        if (first) adopt(userId);
        if (store.get(userId).waiting.length) again = true;
      } while (again);
    } catch (e) {
      console.warn("Plan nicht abgeglichen", e);
    } finally {
      running = null;
    }
  })();
  return running;
}
const without = (waiting: Pending[], sent: Pending[]) => {
  const gone = new Set(sent.map((o) => o.n));
  return waiting.filter((o) => !gone.has(o.n));
};

/** Den gemeinsamen Plan verlassen oder jemanden daraus entfernen */
export async function leavePlan(userId: string, person?: string) {
  await syncPlan(userId); // zuerst senden, was noch zum gemeinsamen Plan gehört
  const { error } = await supabase.rpc("leave_plan", person ? { p_user: person } : {});
  if (error) throw error;
  await syncPlan(userId);
}
