/** Reihenfolge wie in einem Menü. Die Farbe ist das Email des Topfs. */
export const CATEGORIES = [
  { id: "apero", label: "Apéro", color: "#e39a0b" },
  { id: "vorspeise", label: "Vorspeise", color: "#6f9a35" },
  { id: "suppe", label: "Suppe", color: "#de6426" },
  { id: "salat", label: "Salat", color: "#2c7d52" },
  { id: "hauptgang", label: "Hauptgang", color: "#b3141d" },
  { id: "beilage", label: "Beilage", color: "#6d7f92" },
  { id: "dessert", label: "Dessert", color: "#c93a70" },
  { id: "gebaeck", label: "Gebäck", color: "#a5662f" },
  { id: "fruehstueck", label: "Frühstück", color: "#e6b422" },
  { id: "sauce", label: "Sauce", color: "#3a5fa0" },
  { id: "getraenk", label: "Getränk", color: "#1b8587" },
  { id: "vorrat", label: "Vorrat", color: "#6c417f" },
] as const;

/** Nicht mehr zur Auswahl. Rezepte, die so eingeteilt sind, behalten es. */
const RETIRED: readonly string[] = ["beilage", "sauce", "vorrat"];
export const COURSES = CATEGORIES.filter((c) => !RETIRED.includes(c.id));

/** Kirschrot: der Standardtopf, auch für Rezepte ohne Kategorie */
const NEUTRAL = "#b3141d";

export const categoryColor = (ids: string[]) => CATEGORIES.find((c) => c.id === ids[0])?.color ?? NEUTRAL;
export const categoryLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? id;
