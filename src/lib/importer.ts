import { cropDish, forReading, toBase64 } from "./images.ts";
import { parseIngredients } from "./ingredients.ts";
import { findUrl, instagramUrl } from "./links.ts";
import { SUPABASE_KEY, SUPABASE_URL, supabase } from "./supabase.ts";
import type { ImportDraft, RecipeFields } from "./types.ts";

/** Wo der Import steht. done: gemessener Anteil von 0 bis 1, sonst unbekannt. */
export type Stage = { step: "prepare" | "upload" | "read" | "image"; done?: number };
type OnStage = (s: Stage) => void;
/** shared: kam aus einer anderen App, nach dem Speichern geht es dorthin zurück */
export type Imported = { fields: RecipeFields; image: Blob | null; shared?: boolean };

const MESSAGES: Record<string, string> = {
  not_signed_in: "Deine Anmeldung ist abgelaufen. Melde dich neu an.",
  daily_limit: "Das Tageslimit für Importe ist erreicht. Morgen geht es weiter.",
  bad_url: "Das ist keine gültige Webadresse. Kopiere den Link direkt aus dem Browser.",
  not_found: "Diese Seite gibt es nicht. Prüfe den Link.",
  blocked: "Die Seite lässt den Import nicht zu. Fotografiere das Rezept oder erfasse es von Hand.",
  unreachable: "Die Seite antwortet nicht. Versuche es später nochmals.",
  too_large: "Die Seite ist zu gross zum Einlesen.",
  not_a_page: "Hinter dem Link steckt keine Webseite.",
  no_recipe_data: "Auf dieser Seite stehen keine lesbaren Rezeptdaten. Mit hinterlegtem Gemini-Schlüssel kann Casserole auch solche Seiten lesen.",
  no_recipe: "Hier ist kein Rezept zu erkennen.",
  no_gemini_key: "Die Fotoerkennung ist noch nicht eingerichtet. In Supabase fehlt der Schlüssel GEMINI_API_KEY.",
  gemini_key_rejected: "Google lehnt den Gemini-Schlüssel ab. Prüfe GEMINI_API_KEY in Supabase.",
  gemini_busy: "Die Texterkennung von Google ist gerade überlastet. Casserole hat es mehrmals versucht. Probiere es in ein paar Minuten nochmals.",
  gemini_failed: "Das Rezept liess sich nicht lesen. Versuche es nochmals, bei Fotos mit mehr Licht und ohne Schatten.",
  gemini_too_close: "Google gibt diesen gedruckten Text nicht heraus. Versuche es nochmals oder fotografiere nur die Zutaten und ergänze die Schritte von Hand.",
  image_unreadable: "Dieses Bild lässt sich nicht öffnen. Nimm ein JPG oder PNG.",
  instagram: "Instagram gibt den Text nicht an andere Apps weiter. Nimm Screenshots oder füge den Text des Beitrags ein.",
  bad_text: "Das ist zu wenig Text. Es braucht den ganzen Text mit Zutaten und Zubereitung.",
  offline: "Keine Verbindung. Prüfe dein Internet und versuche es nochmals.",
};

export const importError = (e: unknown) =>
  MESSAGES[(e as Error)?.message] ?? "Der Import hat nicht geklappt. Versuche es nochmals.";

/** Wie fetch, meldet aber, wie viel schon hochgeladen ist */
function send(url: string, headers: Record<string, string>, body: string, onStage: OnStage): Promise<Response> {
  return new Promise((ok, fail) => {
    const x = new XMLHttpRequest();
    x.open("POST", url);
    x.responseType = "blob";
    for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v);
    x.upload.onprogress = (e) => e.lengthComputable && onStage({ step: "upload", done: e.loaded / e.total });
    x.upload.onload = () => onStage({ step: "read" });
    x.onload = () => ok(new Response(x.response as Blob, { status: x.status }));
    x.onerror = () => fail(new Error("offline"));
    x.send(body);
  });
}

async function call(body: unknown, onStage?: OnStage): Promise<Response> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error("not_signed_in");
  let res: Response;
  try {
    const url = `${SUPABASE_URL}/functions/v1/import-recipe`;
    const headers = { authorization: `Bearer ${data.session.access_token}`, apikey: SUPABASE_KEY, "content-type": "application/json" };
    res = onStage ? await send(url, headers, JSON.stringify(body), onStage) : await fetch(url, { method: "POST", headers, body: JSON.stringify(body) });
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
    vegetarian: null,
    vegan: null,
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

const fromInstagram = (i: Imported, link: string): Imported => ({
  ...i,
  fields: {
    ...i.fields,
    source_url: instagramUrl(link),
    source_name: i.fields.source_name ? `${i.fields.source_name}, Instagram`.slice(0, 200) : "Instagram",
  },
});

export async function importFromInstagram(input: { photos: Blob[]; text: string; link: string }, onStage: OnStage): Promise<Imported> {
  if (input.photos.length) return fromInstagram(await importFromPhotos(input.photos, onStage), input.link);
  onStage({ step: "read" });
  const draft: ImportDraft = await (await call({ type: "text", text: input.text })).json();
  return fromInstagram({ fields: toFields(draft, "link"), image: null }, input.link);
}

/** Kopierter oder markierter Text, wenn bekannt mit dem Link zur Seite */
export async function importFromText(text: string, link: string, onStage: OnStage): Promise<Imported> {
  onStage({ step: "read" });
  const draft: ImportDraft = await (await call({ type: "text", text: text.slice(0, 20000) })).json();
  const site = link && new URL(link).hostname.replace(/^www\./, "");
  const fields = toFields(draft, "link");
  return { fields: { ...fields, source_url: link || null, source_name: fields.source_name ?? (site || null) }, image: null };
}

export async function importFromUrl(text: string, onStage: OnStage): Promise<Imported> {
  const url = findUrl(text);
  if (!url) throw new Error("bad_url");
  onStage({ step: "read" });
  const draft: ImportDraft = await (await call({ type: "url", url })).json();
  let image: Blob | null = null;
  if (draft.imageUrl) {
    onStage({ step: "image" });
    try {
      image = await (await call({ type: "image", url: draft.imageUrl })).blob();
    } catch (e) {
      console.warn("Bild nicht übernommen", e); // Das Rezept ist wichtiger als das Bild
    }
  }
  // Beschreibungen von Webseiten sind meist Werbetext. Das Feld bleibt leer für eigene Worte.
  return { fields: { ...toFields(draft, "link"), description: null }, image };
}

export async function importFromPhotos(files: Blob[], onStage: OnStage): Promise<Imported> {
  onStage({ step: "prepare" });
  const images = await Promise.all(files.map(async (f) => ({ mimeType: "image/jpeg", data: await toBase64(await forReading(f)) })));
  const draft: ImportDraft = await (await call({ type: "photo", images }, onStage)).json();
  onStage({ step: "image" });
  const dish = draft.dishPhoto;
  const image = dish && files[dish.image] ? await cropDish(files[dish.image], dish.box).catch(() => null) : null;
  return { fields: toFields(draft, "photo"), image };
}

// Übergabe vom Import ans Formular
let handover: Imported | null = null;
export const setHandover = (i: Imported | null) => { handover = i; };
export const getHandover = () => handover;
