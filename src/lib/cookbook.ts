import { CATEGORIES } from "./categories.ts";
import { seasonInfo, SEASONS, type Season } from "./seasons.ts";
import type { Recipe } from "./types.ts";

export type PartId = Season | "immer";
export type Part = { id: PartId; label: string; color: string; courses: { id: string; label: string; recipes: Recipe[] }[] };

const PARTS = [...SEASONS, { id: "immer", label: "Immer", color: "#b3141d" }] as const;

/** Gang: die erste Kategorie in der Reihenfolge eines Menüs */
export const courseOf = (r: Recipe) => CATEGORIES.find((c) => r.categories.includes(c.id))?.id ?? "";

function group(recipes: Recipe[], partsOf: (r: Recipe) => PartId[]): Part[] {
  const sorted = [...recipes].sort((a, b) => a.title.localeCompare(b.title, "de-CH"));
  return PARTS.map((p) => {
    const inPart = sorted.filter((r) => partsOf(r).includes(p.id));
    const courses = [...CATEGORIES, { id: "", label: "Ohne Gang" }]
      .map((c) => ({ id: c.id as string, label: c.label as string, recipes: inPart.filter((r) => courseOf(r) === c.id) }))
      .filter((c) => c.recipes.length);
    return { ...p, courses };
  }).filter((p) => p.courses.length);
}

/**
 * Jedes Rezept steht einmal im Buch, bei seiner ersten Jahreszeit. Im Inhaltsverzeichnis steht es
 * unter jeder Jahreszeit, zu der es passt, sonst fände man die Kürbissuppe im Winter nicht.
 */
export function cookbookPlan(recipes: Recipe[]): { body: Part[]; contents: Part[] } {
  const all = (r: Recipe): PartId[] => {
    const s = seasonInfo(r).seasons;
    return s.length ? s : ["immer"];
  };
  return { body: group(recipes, (r) => all(r).slice(0, 1)), contents: group(recipes, all) };
}
