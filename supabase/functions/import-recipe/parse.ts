// Liest Rezepte aus HTML. Reine Funktionen ohne Netzwerk, damit sie sich testen lassen.

export type Draft = {
  title: string;
  description: string | null;
  categories: string[];
  servings: number | null;
  servingsUnit: string | null;
  prepMinutes: number | null;
  totalMinutes: number | null;
  /** Eine Zeile pro Zutat. Zeilen mit ":" am Ende sind Zwischentitel. */
  ingredients: string[];
  steps: string[];
  notes: string | null;
  sourceUrl: string | null;
  sourceName: string | null;
  imageUrl: string | null;
  /** Nur beim Foto-Import: Ausschnitt mit dem Gericht, 0 bis 1000 */
  dishPhoto?: { image: number; box: [number, number, number, number] } | null;
};

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", auml: "ä", ouml: "ö", uuml: "ü",
  Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß", eacute: "é", egrave: "è", ecirc: "ê", agrave: "à",
  acirc: "â", ccedil: "ç", icirc: "î", ocirc: "ô", ucirc: "û", ndash: "–", mdash: "—", hellip: "…",
  laquo: "«", raquo: "»", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", bdquo: "„", deg: "°",
  frac12: "½", frac14: "¼", frac34: "¾", times: "×", bull: "•", shy: "",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (all, code: string) => {
    if (code[0] === "#") {
      const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    }
    return NAMED[code] ?? all;
  });
}

/** HTML-Reste und doppelte Leerzeichen weg, Umbrüche bleiben */
export function clean(v: unknown): string {
  if (typeof v !== "string" && typeof v !== "number") return "";
  // Manche Seiten kodieren doppelt (&amp;uuml;), darum zweimal
  const text = decodeEntities(decodeEntities(String(v)))
    .replace(/<\s*(br|\/p|\/li|\/div|\/h\d)\b[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/[\u00ad\u200b\ufeff]/g, "");
  return text.replace(/[^\S\n]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{2,}/g, "\n").trim();
}

/** "PT1H30M", "P0DT45M" oder "P0Y0M0DT0H45M" -> Minuten */
export function isoMinutes(v: unknown): number | null {
  if (typeof v === "number") return v > 0 ? Math.round(v) : null;
  if (typeof v !== "string") return null;
  const m = v.trim().match(/^P(?:0+Y)?(?:0+M)?(?:(\d+(?:\.\d+)?)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i);
  if (!m) return null;
  const min = Math.round((+(m[1] ?? 0)) * 1440 + (+(m[2] ?? 0)) * 60 + (+(m[3] ?? 0)) + (+(m[4] ?? 0)) / 60);
  return min > 0 ? min : null;
}

export function parseYield(v: unknown): { servings: number | null; unit: string | null } {
  const list = (Array.isArray(v) ? v : [v]).map(clean).filter(Boolean);
  // "4 Personen" sagt mehr als "4"
  const text = list.find((t) => /\d/.test(t) && /[a-zäöü]/i.test(t)) ?? list.find((t) => /\d/.test(t));
  if (!text) return { servings: null, unit: null };
  const m = text.match(/(\d+(?:[.,]\d+)?)\s*(?:(?:-|–|bis)\s*\d+\s*)?([a-zäöüéè][a-zäöüéè .()-]*)?/i);
  if (!m) return { servings: null, unit: null };
  const servings = parseFloat(m[1].replace(",", "."));
  let unit = (m[2] ?? "").trim().replace(/[.(]+$/, "").trim();
  if (/^(portion|portionen|port|serving|servings|person|personen|pers)\b/i.test(unit)) {
    unit = /^(port|serv)/i.test(unit) ? "Portionen" : "Personen";
  }
  return { servings: servings > 0 && servings < 10000 ? servings : null, unit: unit.slice(0, 40) || null };
}

const CATEGORY_WORDS: [string, RegExp][] = [
  ["apero", /ap[ée]ro|snack|fingerfood|h[äa]ppchen|appetizer|tapas/i],
  ["vorspeise", /vorspeise|entr[ée]e|starter/i],
  ["suppe", /suppe|eintopf|soup/i],
  ["salat", /salat|salad/i],
  ["hauptgang", /haupt(gericht|gang|speise|mahlzeit)|main|mittagessen|abendessen|znacht|zmittag|dinner|lunch/i],
  ["beilage", /beilage|side ?dish/i],
  ["dessert", /dessert|nachtisch|nachspeise|s[üu]ss(speise|es)|s[üu]ß(speise|es)|glac[ée]/i],
  ["gebaeck", /geb[äa]ck|kuchen|torte|\bbacken\b|brot|cookies|guetzli|guetsli|pl[äa]tzchen|w[äa]he|cake|bread/i],
  ["fruehstueck", /fr[üu]hst[üu]ck|brunch|zmorge|breakfast/i],
  ["sauce", /sauce|so(ss|ß)e|\bdip\b|dressing|marinade/i],
  ["getraenk", /getr[äa]nk|drink|cocktail|smoothie|beverage/i],
  ["vorrat", /konfit[üu]re|marmelade|eingemacht|einmachen|vorrat|chutney/i],
];

export function mapCategories(...values: unknown[]): string[] {
  const text = values.flat(3).map(clean).join(" | ");
  return CATEGORY_WORDS.filter(([, re]) => re.test(text)).map(([id]) => id).slice(0, 3);
}

function imageUrlOf(v: unknown, base: string): string | null {
  const first = Array.isArray(v) ? v[0] : v;
  const raw = typeof first === "string" ? first
    : first && typeof first === "object" ? (first as Record<string, unknown>).url ?? (first as Record<string, unknown>).contentUrl
    : null;
  const s = Array.isArray(raw) ? raw[0] : raw;
  if (typeof s !== "string" || !s) return null;
  try {
    const u = new URL(decodeEntities(s), base);
    return /^https?:$/.test(u.protocol) ? u.href : null;
  } catch {
    return null;
  }
}

function stepsOf(v: unknown): string[] {
  if (typeof v === "string") {
    const text = clean(v);
    const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
    return lines;
  }
  if (Array.isArray(v)) return v.flatMap(stepsOf);
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (o.itemListElement) {
      const inner = stepsOf(o.itemListElement);
      const name = clean(o.name);
      if (/^(zubereitung|anleitung|preparation|instructions|directions|method):?$/i.test(name)) return inner;
      return name && inner.length ? [`${name.replace(/:$/, "")}:`, ...inner] : inner;
    }
    const text = clean(o.text) || clean(o.description) || clean(o.name);
    const name = clean(o.name);
    if (!text) return [];
    // Überschrift nur behalten, wenn sie nicht schon der Anfang des Textes oder "Schritt 1" ist
    const useful = name && name !== text && !text.startsWith(name.replace(/…$|\.\.\.$/, "")) &&
      !/^(schritt|step)?\s*\d*\.?$/i.test(name) && name.length < 60;
    return [(useful ? `${name.replace(/[:.]$/, "")}: ` : "") + text.replace(/\n/g, " ")];
  }
  return [];
}

function* walk(node: unknown, depth = 0): Generator<Record<string, unknown>> {
  if (!node || typeof node !== "object" || depth > 8) return;
  if (Array.isArray(node)) {
    for (const n of node) yield* walk(n, depth + 1);
    return;
  }
  const o = node as Record<string, unknown>;
  yield o;
  for (const key of ["@graph", "mainEntity", "mainEntityOfPage", "itemListElement", "item", "hasPart"]) {
    if (o[key]) yield* walk(o[key], depth + 1);
  }
}

const isRecipe = (o: Record<string, unknown>) =>
  [o["@type"]].flat().some((t) => typeof t === "string" && /(^|\/)Recipe$/.test(t));

function parseLooseJson(raw: string): unknown {
  const text = raw.replace(/^\s*(<!--|\/\/\s*<!\[CDATA\[|<!\[CDATA\[)/, "").replace(/(-->|\/\/\s*\]\]>|\]\]>)\s*$/, "").trim();
  try {
    return JSON.parse(text);
  } catch {
    try {
      // Häufigster Fehler: echte Zeilenumbrüche in Zeichenketten, Komma vor schliessender Klammer
      // deno-lint-ignore no-control-regex
      return JSON.parse(text.replace(/[\u0000-\u001f]+/g, " ").replace(/,\s*([}\]])/g, "$1"));
    } catch {
      return null;
    }
  }
}

function meta(html: string, name: string): string | null {
  const re = new RegExp(`<meta\\b[^>]*(?:property|name)\\s*=\\s*["']${name}["'][^>]*>`, "i");
  const tag = html.match(re)?.[0];
  const m = tag?.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  return m ? clean(m[1] ?? m[2]) || null : null;
}

const SITE_NAMES: Record<string, string> = {
  "fooby.ch": "Fooby", "migusto.migros.ch": "Migusto", "chefkoch.de": "Chefkoch", "bettybossi.ch": "Betty Bossi",
  "swissmilk.ch": "Swissmilk", "gutekueche.ch": "GuteKueche", "lecker.de": "Lecker", "annemariewildeisen.ch": "Annemarie Wildeisen",
};

export function siteName(url: string, html = ""): string {
  const host = new URL(url).hostname.replace(/^www\./, "");
  for (const [h, n] of Object.entries(SITE_NAMES)) if (host === h || host.endsWith("." + h)) return n;
  const og = meta(html, "og:site_name");
  return og && og.length <= 40 ? og : host;
}

/** Zutaten: Listen, die als ein einziger Text kommen, an Umbrüchen trennen */
function ingredientsOf(v: unknown): string[] {
  return [v].flat(2).flatMap((x) => {
    if (x && typeof x === "object") {
      const o = x as Record<string, unknown>;
      return clean([o.amount ?? o.value ?? "", o.unitText ?? "", o.name ?? o.text ?? ""].map(clean).join(" ")).split("\n");
    }
    return clean(x).split("\n");
  }).map((s) => s.replace(/\s+/g, " ").replace(/^[-•*–]\s*/, "").trim()).filter(Boolean);
}

/** Reine Werbesätze ("Probiere jetzt ... von FOOBY") weglassen */
function descriptionOf(v: unknown): string | null {
  const text = clean(v);
  return !text || /\b(von|by|de|di) FOOBY\b/i.test(text) ? null : text.slice(0, 4000);
}

/** Einige Seiten nennen nur ein Vorschaubild. Hier die grössere Fassung, falls bekannt. */
export function largerImage(url: string): string | null {
  const u = new URL(url);
  if (u.hostname === "recipeimages.migros.ch") {
    const big = url.replace(/\/resize-width-\d+\//, "/resize-width-1200/");
    return big !== url ? big : null;
  }
  return null;
}

/** Strukturierte Rezeptdaten (schema.org) aus der Seite, oder null */
export function draftFromHtml(html: string, url: string): Draft | null {
  const blocks = [...html.matchAll(/<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)];
  const candidates: Draft[] = [];
  for (const [, raw] of blocks) {
    for (const o of walk(parseLooseJson(raw))) {
      if (!isRecipe(o)) continue;
      const { servings, unit } = parseYield(o.recipeYield ?? o.yield);
      const prep = isoMinutes(o.prepTime);
      const cook = isoMinutes(o.cookTime);
      candidates.push({
        title: clean(o.name).replace(/\n/g, " ").slice(0, 200) || meta(html, "og:title") || "",
        description: descriptionOf(o.description),
        categories: mapCategories(o.recipeCategory, o.keywords, o.name),
        servings,
        servingsUnit: servings ? unit ?? "Portionen" : null,
        prepMinutes: prep,
        totalMinutes: isoMinutes(o.totalTime) ?? (prep || cook ? (prep ?? 0) + (cook ?? 0) : null),
        ingredients: ingredientsOf(o.recipeIngredient ?? o.ingredients),
        steps: stepsOf(o.recipeInstructions),
        notes: null,
        sourceUrl: url,
        sourceName: siteName(url, html),
        imageUrl: imageUrlOf(o.image, url) ?? imageUrlOf(meta(html, "og:image"), url),
      });
    }
  }
  const score = (d: Draft) => d.ingredients.length + d.steps.length * 2;
  const best = candidates.sort((a, b) => score(b) - score(a))[0];
  return best && best.title && best.ingredients.length ? best : null;
}

/** Lesbarer Text der Seite für die Auswertung durch Gemini */
export function pageText(html: string): string {
  const body = html
    .replace(/<(script|style|noscript|svg|template|iframe|nav|footer)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");
  const title = clean(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? "");
  return `${title}\n${clean(body)}`.slice(0, 40000);
}

export const pageImage = (html: string, url: string) => imageUrlOf(meta(html, "og:image"), url);

/** Meta untersagt das automatische Auslesen von Beiträgen. Diese Links fragen wir nie ab. */
export const isInstagram = (raw: string) => /^https?:\/\/([\w-]+\.)*(instagram\.com|instagr\.am)(\/|$|\?)/i.test(raw.trim());

/** Verhindert, dass über den Import interne Adressen abgefragt werden */
export function isPublicUrl(raw: string): URL | null {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) return null;
  if (u.port && u.port !== "80" && u.port !== "443") return null;
  const h = u.hostname.toLowerCase().replace(/\.$/, "");
  if (h.startsWith("[") || !h.includes(".")) return null;
  if (/^\d+(\.\d+){0,3}$/.test(h) || /^0x/i.test(h)) return null;
  if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp|arpa)$/.test(h)) return null;
  return u;
}

export function isPrivateIp(ip: string): boolean {
  if (ip.includes(":")) {
    const v = ip.toLowerCase();
    return v === "::" || v === "::1" || /^(fc|fd|fe[89ab]|ff)/.test(v) || v.startsWith("::ffff:") || v.startsWith("64:ff9b:");
  }
  const [a, b] = ip.split(".").map(Number);
  return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b < 32) || (a === 192 && (b === 168 || b === 0)) || (a === 198 && (b === 18 || b === 19));
}

// ---------------------------------------------------------------- Umlaute
// Das kleine Ersatzmodell von Google schreibt manchmal «Kuerbisbrot» statt «Kürbisbrot».

/** ue, oe und ae, die keine Umlaute sind: Sauerteig, Quelle, zuerst, eventuell, Baguette, Fondue, Paella, Boeuf, soeben */
const TWO_SOUNDS = new RegExp([
  "[aeq]ue", "ue(?!\\p{L})", "zue(?!rch|rich|cht|gi|gel|nd|ngl)", "[td]uell", "manuell", "annuell", "sexuell", "[gd]uett", "menuett", "manuel", "samuel",
  "barbecue", "fondue", "revue", "statue", "puert", "paell", "[hr]ael", "maest", "caesar", "aero",
  "oeu", "soeben", "oes?(?!\\p{L})", "poe[tms]", "koex", "oboe", "noel",
].join("|"), "iuy");
const UMLAUT: Record<string, string> = { ae: "ä", oe: "ö", ue: "ü", Ae: "Ä", Oe: "Ö", Ue: "Ü", AE: "Ä", OE: "Ö", UE: "Ü" };

function withUmlauts(text: string): { text: string; words: Set<string> } {
  const words = new Set<string>();
  const done = text.replace(/\p{L}+/gu, (word) => {
    let out = "";
    for (let i = 0; i < word.length;) {
      TWO_SOUNDS.lastIndex = i;
      const keep = TWO_SOUNDS.exec(word)?.[0];
      const umlaut = UMLAUT[word.slice(i, i + 2)];
      out += keep ?? umlaut ?? word[i];
      i += keep?.length ?? (umlaut ? 2 : 1);
    }
    if (out !== word) words.add(word.toLowerCase());
    return out;
  });
  return { text: done, words };
}

/** Stellt Umlaute wieder her, aber nur in deutschen Rezepten, denen sie offensichtlich fehlen. Dazu ss statt ß. */
export function repairUmlauts(texts: string[]): string[] {
  const swiss = texts.map((t) => t.replace(/ß/g, "ss"));
  const all = swiss.join("\n");
  const german = /(?<!\p{L})(und|mit|den|das|der|zum)(?!\p{L})/iu.test(all);
  if (!german || withUmlauts(all).words.size < 3) return swiss;
  return swiss.map((t) => withUmlauts(t).text.replace(/(\d) ?C(?!\p{L})/gu, "$1 °C"));
}
