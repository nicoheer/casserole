export type ShoppingState = {
  /** Rezept -> Faktor zur ursprünglichen Menge */
  recipes: Record<string, number>;
  /** Abgehakt -> Menge beim Abhaken. Ändert sich die Menge, gilt der Haken nicht mehr. */
  done: Record<string, string>;
  extra: { id: string; text: string; done: boolean }[];
  /** Aus welcher Woche die Liste stammt, wie oft jedes Rezept darin vorkam und ab welchem Tag sie gilt */
  week?: { monday: string; counts: Record<string, number>; from?: string };
};

/**
 * Legt den Wochenplan auf die Liste. Dieselbe Woche nochmals: Angepasste Portionen, Haken und von Hand
 * Dazugelegtes bleiben. Eine andere Woche ersetzt die Liste oder kommt dazu.
 */
export function withWeek(s: ShoppingState, monday: string, counts: Record<string, number>, replace: boolean, from?: string): ShoppingState {
  const week = { monday, counts, ...(from ? { from } : {}) };
  if (s.week?.monday === monday) {
    const old = s.week.counts;
    const byHand = Object.entries(s.recipes).filter(([id]) => !old[id] && !counts[id]);
    const planned = Object.entries(counts).map(([id, n]) => [id, old[id] && s.recipes[id] ? (s.recipes[id] / old[id]) * n : n] as const);
    return { ...s, week, recipes: Object.fromEntries([...byHand, ...planned]) };
  }
  if (replace) return { week, recipes: { ...counts }, done: {}, extra: s.extra.filter((e) => !e.done) };
  const recipes = { ...s.recipes };
  for (const [id, n] of Object.entries(counts)) recipes[id] = (recipes[id] ?? 0) + n;
  return { ...s, week, recipes };
}
