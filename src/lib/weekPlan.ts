import { useMemo } from "react";
import { changePlan, usePlanState } from "./plan.ts";
import type { PlanState } from "./planState.ts";

export function useWeekPlan(userId: string) {
  const { days, owner, members, id, waiting } = usePlanState(userId);
  const actions = useMemo(() => {
    const change = (fn: (days: PlanState["days"]) => PlanState["days"]) => changePlan(userId, (p) => ({ ...p, days: fn(p.days) }));
    const without = (days: PlanState["days"], day: string, recipe: string) => ({ ...days, [day]: (days[day] ?? []).filter((x) => x !== recipe) });
    const and = (days: PlanState["days"], day: string, recipe: string) => ({ ...days, [day]: [...(days[day] ?? []).filter((x) => x !== recipe), recipe] });
    return {
      /** Legt ein Menü zu einem Tag dazu, auch wenn dort schon etwas geplant ist */
      add: (day: string, recipe: string) => change((d) => (d[day]?.includes(recipe) ? d : and(d, day, recipe))),
      remove: (day: string, recipe: string) => change((d) => without(d, day, recipe)),
      move: (recipe: string, from: string, to: string) => change((d) => and(without(d, from, recipe), to, recipe)),
      replace: (day: string, old: string, recipe: string) => change((d) => ({ ...d, [day]: [...new Set((d[day] ?? []).map((x) => (x === old ? recipe : x)))] })),
    };
  }, [userId]);
  return { planId: id, owner, days, members, waiting, ...actions };
}
