import { useMemo } from "react";
import { changePlan, usePlanState } from "./plan.ts";

export function useWeekPlan(userId: string) {
  const { days, owner, members, id, waiting } = usePlanState(userId);
  const actions = useMemo(() => {
    const change = (fn: (days: Record<string, string>) => Record<string, string>) => changePlan(userId, (p) => ({ ...p, days: fn(p.days) }));
    return {
      setDay: (day: string, recipeId: string | null) => change(({ [day]: _, ...rest }) => (recipeId ? { ...rest, [day]: recipeId } : rest)),
      /** Auf einen anderen Tag legen. Ist der belegt, tauschen die beiden. */
      swap: (a: string, b: string) => change(({ [a]: x, [b]: y, ...rest }) => ({ ...rest, ...(y ? { [a]: y } : {}), ...(x ? { [b]: x } : {}) })),
    };
  }, [userId]);
  return { planId: id, owner, days, members, waiting, ...actions };
}
