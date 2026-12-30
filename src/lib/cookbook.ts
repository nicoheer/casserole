import { CATEGORIES } from "./categories.ts";
import type { Recipe } from "./types.ts";

export type Course = { id: string; label: string; color: string; recipes: Recipe[] };

/** Reihenfolge im gedruckten Kochbuch: Apéro zu Beginn, Desserts zum Schluss */
const BOOK_ORDER = ["apero", "getraenk", "vorspeise", "suppe", "salat", "hauptgang", "beilage", "sauce", "vorrat", "fruehstueck", "", "gebaeck", "dessert"];

/** Gang: die zuerst gewählte Kategorie, die auch die Farbe des Topfs bestimmt. So steht jedes Rezept genau einmal im Buch. */
export const courseOf = (r: Recipe) => (BOOK_ORDER.includes(r.categories[0]) ? r.categories[0] : "");

export function cookbookPlan(recipes: Recipe[]): Course[] {
  const sorted = [...recipes].sort((a, b) => a.title.localeCompare(b.title, "de-CH"));
  return BOOK_ORDER.map((id) => {
    const c = CATEGORIES.find((x) => x.id === id);
    return { id, label: c?.label ?? "Weitere Rezepte", color: c?.color ?? "#6d5c59", recipes: sorted.filter((r) => courseOf(r) === id) };
  }).filter((c) => c.recipes.length);
}
