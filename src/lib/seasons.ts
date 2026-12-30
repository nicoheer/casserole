import type { Ingredient, Recipe } from "./types.ts";

// Saison aus den Zutaten. Grundlage: Saisontabelle der Schweizer Gemüseproduzenten (gemuese.ch) und für
// Früchte der Kalender von gesal.ch. Eine Jahreszeit zählt, wenn die Zutat dann mindestens zwei Monate
// Saison hat. Lagergemüse, das es offiziell das ganze Jahr gibt, steht bei seiner klassischen Zeit.
// Zwiebeln, Rüebli, Kartoffeln, Kräuter und Zitronen sagen nichts über die Saison aus und fehlen darum.

export const SEASONS = [
  { id: "fruehling", label: "Frühling", color: "#6f9a35" },
  { id: "sommer", label: "Sommer", color: "#e39a0b" },
  { id: "herbst", label: "Herbst", color: "#a5662f" },
  { id: "winter", label: "Winter", color: "#3a6ea5" },
] as const;
export type Season = (typeof SEASONS)[number]["id"];

const F: Season = "fruehling", S: Season = "sommer", H: Season = "herbst", W: Season = "winter";
// Wortanfang und Wortende, die auch bei Umlauten stimmen
const A = "(?<![a-zäöüéè])", Z = "(?![a-zäöüéè])";

const PRODUCE: [Season[], string][] = [
  // Frühling
  [[F], "spargel|asparagus|rhabarber|rhubarb|bärlauch|morchel|mairübe|löwenzahn"],
  [[F, S], "radieschen|lattich|holunderblüte|spitzkohl|spitzkabis"],
  [[F, S, H], "kohlrabi|krautstiel|mangold|rucola|pak[ -]?choi"],
  [[F, H], "spinat|spinach"],
  // Sommer
  [[S], `gurke|cucumber|melone|kefe|zuckerschote|(frische|ausgelöste) erbsen|erdbeer|strawberr|himbeer|raspberr|heidelbeer|blueberr|brombeer|blackberr|johannisbeer|stachelbeer|${A}cassis${Z}|aprikose|apricot|pfirsich|${A}peach|nektarine|mirabelle|${A}kirschen?${Z}|cherries`],
  [[S, H], `tomate|tomato(?!-)|aubergine|eggplant|zucchetti|zucchini|courgette|${A}peperoni|${A}paprika(schote)?n?${Z}|bell pepper|(grüne|stangen|busch|breite|feine) ?bohnen|zuckermais|maiskolben|corn on the cob|artischocke|broccoli|brokkoli|blumenkohl|cauliflower|romanesco|fenchel|fennel|steinpilz|eierschwämm|pfifferling|zwetschge|pflaume|${A}plums?${Z}|${A}feigen?${Z}|holunderbeer`],
  // Herbst und Winter
  [[H], `traube(?!nkern)|${A}grapes?${Z}|quitte|hagebutte|${A}(reh|hirsch)(?!ling|horn)|wildschwein|gämse|gams(pfeffer|fleisch)`],
  [[H, W], `kürbis|butternut|hokkaido|pumpkin|squash|marroni|marone|kastanie|chestnut|${A}randen?${Z}|rote bete|beetroot|pastinake|parsnip|petersilienwurzel|(knollen|wurzel)?sellerie(knolle|wurzel)|knollensellerie|celeriac|schwarzwurzel|topinambur|süsskartoffel|süßkartoffel|sweet potato|rosenkohl|brussels sprout|chinakohl|wirz|wirsing|rotkohl|rotkabis|blaukraut|blaukabis|weisskohl|weißkohl|weisskabis|${A}kabis|${A}kohl${Z}|cabbage|sauerkraut|chicor[ée]e|cicorino|radicchio|nüssli|feldsalat|zuckerhut|${A}lauch(?!zwiebel)|${A}leeks?${Z}|${A}äpfel|${A}apfel(?!sine)|${A}apples?${Z}|${A}birnen?${Z}|${A}pears?${Z}|granatapfel|cranberr|preiselbeer|${A}kakis?${Z}`],
  // Winter
  [[W], "federkohl|grünkohl|palmkohl|cavolo nero|kalettes|(?<![a-z])kale(?![a-z])|mandarine|clementine|blutorange"],
];
const RULES = PRODUCE.map(([seasons, words]) => ({ seasons, re: new RegExp(words, "i") }));

/** Haltbar gemacht, also unabhängig von der Saison */
const PRESERVED = /dosen?(?![a-zäöü])|konserve|pelati|passata|getrocknet|gedörrt|dörr|tiefgekühlt|tiefkühl|gefroren|(?<![a-z])tk(?![a-z])|eingelegt|in öl|canned|dried|frozen|tinned/i;
/** Verarbeitet: Tomatenpüree, Apfelessig, Kürbiskerne. Gilt nur für den Namen vor Komma oder Klammer. */
const PROCESSED = /püree|mark(?![a-z])|essig|konfitüre|marmelade|gelee|sirup|pulver|saft|(?<![a-z])\S*mus(?![a-z])|kerne?n?(?![a-z])|kernöl|samen|öl(?![a-z])|likör|schnaps|wein(?![a-z])|sauce|ketchup|chutney|senf|zucker(?!mais|hut|schote)|gewürz|edelsüss|bouillon|\bpaste|tee(?![a-z])|vinegar|juice|puree|paste(?![a-z])|jam(?![a-z])|seeds?(?![a-z])/i;
const PRESERVED_UNITS = /^(dosen?|glas|gläser|beutel|sachets?)$/i;
/** Löffelweise ist es Würze und keine Hauptzutat */
const PINCH_UNITS = /^(el|tl|kl|esslöffel|teelöffel|kaffeelöffel|msp|messerspitzen?|prisen?|tbsp|tsp|pinch|spritzer|tropfen)$/i;

function seasonsOf(name: string, unit: string | null): Season[] | null {
  if (unit && PRESERVED_UNITS.test(unit)) return null;
  if (PRESERVED.test(name) || PROCESSED.test(name.split(/[,(]/)[0])) return null;
  // Cherrytomaten und Granatäpfel sind keine Kirschen und keine Äpfel
  const text = name.replace(/(kirsch|cherry)[ -]?tomat/gi, "tomat").replace(/granatäpfel/gi, "granatapfel");
  if (unit && PINCH_UNITS.test(unit) && !/bärlauch/i.test(text)) return null;
  return RULES.find((r) => r.re.test(text))?.seasons ?? null;
}

export type SeasonInfo = {
  /** Leer heisst: immer */
  seasons: Season[];
  /** Zutaten, die den Ausschlag geben */
  because: string[];
};

/** Jahreszeiten, in denen alle Saisonzutaten zusammen frisch sind. Gibt es keine, dann die mit den meisten. */
export function recipeSeasons(r: { title: string; ingredients: Ingredient[] }): SeasonInfo {
  const hits: { seasons: Season[]; name: string }[] = [];
  for (const i of r.ingredients) {
    if ("group" in i) continue;
    const seasons = seasonsOf(i.name, i.unit);
    const name = i.name.split(/[,(]/)[0].trim();
    if (seasons && !hits.some((h) => h.name === name)) hits.push({ seasons, name });
  }
  // Der Titel hilft, wenn die Zutaten nichts hergeben ("Spargelrisotto" mit "500 g weisse Stangen")
  if (!hits.length) {
    const seasons = seasonsOf(r.title, null);
    if (seasons) hits.push({ seasons, name: r.title });
  }
  if (!hits.length) return { seasons: [], because: [] };
  const count = (s: Season) => hits.filter((h) => h.seasons.includes(s)).length;
  const best = Math.max(...SEASONS.map((s) => count(s.id)));
  return {
    seasons: SEASONS.filter((s) => count(s.id) === best).map((s) => s.id),
    because: hits.map((h) => h.name).filter((n) => n !== r.title),
  };
}

const cache = new WeakMap<Recipe, SeasonInfo>();
export function seasonInfo(r: Recipe): SeasonInfo {
  let info = cache.get(r);
  // Von Hand Gewähltes geht vor. Im gespeicherten Stand auf dem Gerät kann das Feld noch fehlen.
  if (!info) cache.set(r, info = r.seasons ? { seasons: SEASONS.map((s) => s.id).filter((s) => r.seasons!.includes(s)), because: [] } : recipeSeasons(r));
  return info;
}

/** Meteorologische Jahreszeit: Frühling beginnt am 1. März */
export const currentSeason = (d = new Date()): Season => ([W, F, S, H] as const)[Math.floor(((d.getMonth() + 1) % 12) / 3)];
export const seasonsText = (list: Season[]) => list.map(seasonLabel).join(", ") || "Immer";
export const seasonLabel = (id: Season) => SEASONS.find((s) => s.id === id)!.label;
