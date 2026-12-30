import { useMemo } from "react";
import { deviceStore } from "./device.ts";
import { type ShoppingState, withWeek } from "./shoppingState.ts";

const EMPTY: ShoppingState = { recipes: {}, done: {}, extra: [] };
/** Die Liste bleibt auf dem Gerät. So geht sie auch im Laden ohne Empfang. */
const store = deviceStore<ShoppingState>("casserole.einkauf", EMPTY, (v) => !!v.recipes && !!v.done && Array.isArray(v.extra));
export const forgetShopping = store.forget;

export function useShopping(userId: string) {
  const list = store.use(userId);
  const actions = useMemo(() => {
    const change = (fn: (s: ShoppingState) => ShoppingState) => store.change(userId, fn);
    return {
      /** Neue kommen mit der ursprünglichen Menge dazu, bestehende behalten ihre */
      setRecipes: (ids: Iterable<string>) =>
        change((s) => ({ ...s, recipes: Object.fromEntries([...ids].map((id) => [id, s.recipes[id] ?? 1])) })),
      setWeek: (monday: string, counts: Record<string, number>, replace: boolean) => change((s) => withWeek(s, monday, counts, replace)),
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
