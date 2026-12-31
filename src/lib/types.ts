import type { Season } from "./seasons.ts";

export type Ingredient =
  | { group: string }
  | { amount: number | null; amountMax?: number | null; unit: string | null; name: string };

export type Recipe = {
  id: string;
  owner_id: string;
  title: string;
  description: string | null;
  categories: string[];
  /** null: aus den Zutaten abgeleitet, leere Liste: immer */
  seasons: Season[] | null;
  /** Von Hand gewählt. null: aus den Zutaten abgeleitet */
  vegetarian: boolean | null;
  /** Von Hand gewählt. null: aus den Zutaten abgeleitet */
  vegan: boolean | null;
  servings: number | null;
  servings_unit: string | null;
  prep_minutes: number | null;
  total_minutes: number | null;
  ingredients: Ingredient[];
  steps: string[];
  notes: string | null;
  source_type: "photo" | "link" | "manual";
  source_url: string | null;
  source_name: string | null;
  image_path: string | null;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
};

export type RecipeFields = Omit<Recipe, "id" | "owner_id" | "created_at" | "updated_at" | "updated_by" | "image_path">;

/** Frühere Fassung eines Rezepts, ohne Bild */
export type Version = { id: number; saved_by: string | null; saved_at: string; data: Omit<RecipeFields, "source_type"> };

/** Eigenes Foto oder Bemerkung zu einem Rezept */
export type Entry = {
  id: string; recipe_id: string; user_id: string; body: string | null; photos: string[]; created_at: string;
};

export type Rating = { recipe_id: string; user_id: string; value: number };
export type Cookbook = { id: string; owner_id: string; name: string; created_at: string };
export type CookbookMember = { cookbook_id: string; user_id: string; role: "owner" | "editor" | "viewer" };
export type CookbookRecipe = { cookbook_id: string; recipe_id: string };
export type CollectionShare = { owner_id: string; member_id: string; can_edit?: boolean };
export type RecipeShare = { recipe_id: string; user_id: string; can_edit?: boolean };
export type ShareTarget =
  | { kind: "cookbook"; id: string; name: string }
  | { kind: "recipe"; id: string; name: string }
  | { kind: "collection" }
  | { kind: "plan"; id: string };

/** Antwort der Import-Funktion, siehe supabase/functions/import-recipe/parse.ts */
export type ImportDraft = {
  title: string;
  description: string | null;
  categories: string[];
  servings: number | null;
  servingsUnit: string | null;
  prepMinutes: number | null;
  totalMinutes: number | null;
  ingredients: string[];
  steps: string[];
  notes: string | null;
  sourceUrl: string | null;
  sourceName: string | null;
  imageUrl: string | null;
  dishPhoto?: { image: number; box: [number, number, number, number] } | null;
};
