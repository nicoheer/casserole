import { useMemo } from "react";
import { deviceStore } from "./device.ts";
import { addDays, isoDay } from "./week.ts";

/** Tag -> Rezept */
type Plan = { days: Record<string, string> };
const store = deviceStore<Plan>("casserole.woche", { days: {} }, (v) => typeof v.days === "object" && v.days !== null);
export const forgetPlan = store.forget;

export function useWeekPlan(userId: string) {
  const { days } = store.use(userId);
  const actions = useMemo(() => ({
    setDay: (day: string, recipeId: string | null) => store.change(userId, (p) => {
      // Was mehr als zwei Monate her ist, braucht niemand mehr
      const oldest = addDays(isoDay(), -60);
      const kept = Object.entries(p.days).filter(([d]) => d !== day && d >= oldest);
      return { days: Object.fromEntries(recipeId ? [...kept, [day, recipeId]] : kept) };
    }),
    /** Auf einen anderen Tag legen. Ist der belegt, tauschen die beiden. */
    swap: (a: string, b: string) => store.change(userId, (p) => {
      const { [a]: x, [b]: y, ...rest } = p.days;
      return { days: { ...rest, ...(y ? { [a]: y } : {}), ...(x ? { [b]: x } : {}) } };
    }),
  }), [userId]);
  return { days, ...actions };
}
