import { cropDish, forReading, toBase64 } from "./images.ts";
import { parseIngredients } from "./ingredients.ts";
import { SUPABASE_KEY, SUPABASE_URL, supabase } from "./supabase.ts";
import type { ImportDraft, RecipeFields } from "./types.ts";

export type Imported = { fields: RecipeFields; image: Blob | null };

const MESSAGES: Record<string, string> = {
  not_signed_in: "Deine Anmeldung ist abgelaufen. Melde dich neu an.",
  daily_limit: "Das Tageslimit für Importe ist erreicht. Morgen geht es weiter.",
  bad_url: "Das ist keine gültige Webadresse. Kopier den Link direkt aus dem Browser.",
  not_found: "Diese Seite gibt es nicht. Prüf den Link.",
  blocked: "Die Seite lässt den Import nicht zu. Fotografier das Rezept oder erfass es von Hand.",
  unreachable: "Die Seite antwortet nicht. Versuch es später nochmals.",
  too_large: "Die Seite ist zu gross zum Einlesen.",
  not_a_page: "Hinter dem Link steckt keine Webseite.",
  no_recipe_data: "Auf dieser Seite stehen keine lesbaren Rezeptdaten. Mit hinterlegtem Gemini-Schlüssel kann Casserole auch solche Seiten lesen.",
  no_recipe: "Hier ist kein Rezept zu erkennen.",
  no_gemini_key: "Die Fotoerkennung ist noch nicht eingerichtet. In Supabase fehlt der Schlüssel GEMINI_API_KEY.",
  gemini_key_rejected: "Google lehnt den Gemini-Schlüssel ab. Prüf GEMINI_API_KEY in Supabase.",
  gemini_busy: "Gemini ist gerade ausgelastet oder das Kontingent ist aufgebraucht. Versuch es später nochmals.",
  gemini_failed: "Das Rezept liess sich nicht lesen. Versuch es nochmals, bei Fotos mit mehr Licht und ohne Schatten.",
  image_unreadable: "Dieses Bild lässt sich nicht öffnen. Nimm ein JPG oder PNG.",
  instagram: "Instagram gibt den Text nicht an andere Apps weiter. Nimm Screenshots oder füg den Text des Beitrags ein.",
  bad_text: "Füg den ganzen Text des Beitrags ein, mit Zutaten und Zubereitung.",
  offline: "Keine Verbindung. Prüf dein Internet und versuch es nochmals.",
};

export const importError = (e: unknown) =>
  MESSAGES[(e as Error)?.message] ?? "Der Import hat nicht geklappt. Versuch es nochmals.";

async function call(body: unknown): Promise<Response> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("not_signed_in");
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/import-recipe`, {
      method: "POST",
      headers: { authorization: `Bearer ${data.session.access_token}`, apikey: SUPABASE_KEY, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("offline");
  }
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? "server");
  return res;
}

function toFields(d: ImportDraft, source_type: "photo" | "link"): RecipeFields {
  return {
    title: d.title,
    description: d.description,
    categories: d.categories,
    seasons: null,
    servings: d.servings,
    servings_unit: d.servingsUnit,
    prep_minutes: d.prepMinutes,
    total_minutes: d.totalMinutes,
    ingredients: parseIngredients(d.ingredients.join("\n")),
    steps: d.steps,
    notes: d.notes,
    source_type,
    source_url: d.sourceUrl,
    source_name: d.sourceName,
  };
}

/** Findet den Link auch in geteiltem Text wie "Schau mal: https://..." */
export function findUrl(text: string): string | null {
  const m = text.match(/https?:\/\/[^\s<>"']+/i)?.[0]?.replace(/[).,;!]+$/, "");
  if (m) return m;
  const bare = text.trim();
  return /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(bare) ? `https://${bare}` : null;
}

export const isInstagram = (url: string) => /^https?:\/\/([\w-]+\.)*(instagram\.com|instagr\.am)(\/|$|\?)/i.test(url);

/** Link zum Beitrag ohne die angehängten Kennungen, mit denen Instagram das Teilen verfolgt */
export function instagramUrl(text: string): string | null {
  const url = findUrl(text);
  return url && isInstagram(url) ? url.replace(/[?#].*$/, "") : null;
}

const fromInstagram = (i: Imported, link: string): Imported => ({
  ...i,
  fields: {
    ...i.fields,
    source_url: instagramUrl(link),
    source_name: i.fields.source_name ? `${i.fields.source_name}, Instagram`.slice(0, 200) : "Instagram",
  },
});

export async function importFromInstagram(input: { photos: Blob[]; text: string; link: string }): Promise<Imported> {
  if (input.photos.length) return fromInstagram(await importFromPhotos(input.photos), input.link);
  const draft: ImportDraft = await (await call({ type: "text", text: input.text })).json();
  return fromInstagram({ fields: toFields(draft, "link"), image: null }, input.link);
}

export async function importFromUrl(text: string): Promise<Imported> {
  const url = findUrl(text);
  if (!url) throw new Error("bad_url");
  const draft: ImportDraft = await (await call({ type: "url", url })).json();
  let image: Blob | null = null;
  if (draft.imageUrl) {
    try {
      image = await (await call({ type: "image", url: draft.imageUrl })).blob();
    } catch (e) {
      console.warn("Bild nicht übernommen", e); // Das Rezept ist wichtiger als das Bild
    }
  }
  // Beschreibungen von Webseiten sind meist Werbetext. Das Feld bleibt leer für eigene Worte.
  return { fields: { ...toFields(draft, "link"), description: null }, image };
}

export async function importFromPhotos(files: Blob[]): Promise<Imported> {
  const images = await Promise.all(files.map(async (f) => ({ mimeType: "image/jpeg", data: await toBase64(await forReading(f)) })));
  const draft: ImportDraft = await (await call({ type: "photo", images })).json();
  const dish = draft.dishPhoto;
  const image = dish && files[dish.image] ? await cropDish(files[dish.image], dish.box).catch(() => null) : null;
  return { fields: toFields(draft, "photo"), image };
}

// Übergabe vom Import ans Formular
let handover: Imported | null = null;
export const setHandover = (i: Imported | null) => { handover = i; };
export const getHandover = () => handover;
