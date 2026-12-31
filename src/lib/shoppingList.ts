import { useMemo } from "react";
import { changePlan, usePlanState } from "./plan.ts";
import { type ShoppingState, withWeek } from "./shoppingState.ts";

export function useShopping(userId: string) {
  const { recipes, done, extra, week } = usePlanState(userId);
  const actions = useMemo(() => {
    const change = (fn: (s: ShoppingState) => ShoppingState) =>
      changePlan(userId, ({ days, ...s }) => ({ ...fn(s), days }));
    return {
      /** Neue kommen mit der ursprünglichen Menge dazu, bestehende behalten ihre */
      setRecipes: (ids: Iterable<string>) =>
        change((s) => ({ ...s, recipes: Object.fromEntries([...ids].map((id) => [id, s.recipes[id] ?? 1])) })),
      setWeek: (monday: string, counts: Record<string, number>, replace: boolean, from: string) => change((s) => withWeek(s, monday, counts, replace, from)),
      setFactor: (id: string, factor: number) => change((s) => ({ ...s, recipes: { ...s.recipes, [id]: factor } })),
      removeRecipe: (id: string) => change((s) => ({ ...s, recipes: Object.fromEntries(Object.entries(s.recipes).filter(([x]) => x !== id)) })),
      setDone: (key: string, amount: string | null) => change((s) => {
        const { [key]: _, ...done } = s.done;
        return { ...s, done: amount === null ? done : { ...done, [key]: amount } };
      }),
      addExtra: (text: string) => change((s) => ({ ...s, extra: [...s.extra, { id: crypto.randomUUID(), text, done: false }] })),
      toggleExtra: (id: string) => change((s) => ({ ...s, extra: s.extra.map((e) => (e.id === id ? { ...e, done: !e.done } : e)) })),
      clear: () => change(() => ({ recipes: {}, done: {}, extra: [] })),
    };
  }, [userId]);
  return { recipes, done, extra, week, ...actions, empty: !Object.keys(recipes).length && !extra.length };
}
