import { formatAmount } from "./ingredients.ts";
import type { Ingredient } from "./types.ts";

// Macht aus den Zutaten mehrerer Rezepte eine Einkaufsliste: Gleiches wird zusammengezählt,
// Küchenangaben wie "fein gehackt" fallen weg, sortiert wird nach Abteilung im Laden.

export const AISLES = [
  { id: "frisch", label: "Gemüse und Früchte" },
  { id: "fleisch", label: "Fleisch und Fisch" },
  { id: "milch", label: "Milchprodukte und Eier" },
  { id: "backen", label: "Brot und Backen" },
  { id: "vorrat", label: "Teigwaren, Reis und Vorrat" },
  { id: "getraenk", label: "Getränke" },
  { id: "gewuerz", label: "Gewürze, Öl und Essig" },
  { id: "sonst", label: "Weiteres" },
] as const;
export type Aisle = (typeof AISLES)[number]["id"];

// Reihenfolge zählt: Der erste Treffer gilt, darum stehen zusammengesetzte Wörter zuerst.
const RULES: [Aisle, RegExp][] = [
  ["getraenk", /teebeutel|(?<![a-z])tee(?![a-z])/i],
  ["milch", /käse|margarine|burrata|soja-?(drink|rahm|joghurt|jogurt)|hafer-?(drink|rahm)/i],
  ["gewuerz", /(?<!in )(öl|essig)(?![a-zäöü])|fleur de sel/i],
  ["frisch", /fleischtomate|butternut|buttersalat|kopfsalat|eisberg|pfefferminz|peperon|zuckerschote|zuckermais|zuckerhut|weintraube|(zitronen|limetten|orangen)(saft|schale|zeste|abrieb)|süssholz|currykraut|kohlrabi|weisskohl|radicchio|chicor[ée]e|pak[ -]?choi/i],
  ["vorrat", /bouillon|brühe|fond$|kokosmilch|püree|tomatenmark|passata|pelati|erdnussbutter|kapern|oliven(?!öl)|sardelle|kichererbse|dörr|getrocknete (tomate|feige|aprikose|pflaume|pilz|steinpilz)|röstzwiebel|weinbeer|rosine|sultanine|konfitüre|ketchup|mayonnaise|apfelmus/i],
  ["backen", /backpulver|kakao|puderzucker|vanille|zucker|mehl(?!ig)|hefe|natron|stärke|maizena|gelatine|agar|schokolade|schoggi|kuvertüre|mandel|nüsse|(?<!muskat)nuss(?!t)|kerne|pistazie|honig|(ahorn|agaven)(dick)?s(irup|aft)|brot|brötchen|toast|baguette|teig(?!waren)|mohn/i],
  ["gewuerz", /muskat|salz|pfeffer|pulver|gewürz|zimt|curry|kurkuma|kümmel|paprika(?!schote)|safran|nelke|lorbeer|wacholder|kardamom|sternanis|samen|senf|sojasauce|fischsauce|worcester|tabasco|sriracha|(?<!hafer)flocken|oregano|majoran|sesam/i],
  ["getraenk", /wein(?![a-z])|bier(?![a-z])|prosecco|sekt|mineral|sirup|saft(?![a-z])|(?<![a-z])rum(?![a-z])|(?<![a-z])kirsch(?![a-z])|likör|cognac|whisky|marsala|noilly|kaffee|espresso|tee(?![a-z])/i],
  ["fleisch", /fleisch|gehacktes|speck|schinken|poulet|huhn|hähnchen|hühner(?!ei)|(?<![a-z])rind|kalb|schwein|lamm|wurst|würst|salami|cervelat|chorizo|steak|filet|entrecôte|geschnetzeltes|fisch|lachs|forelle|thon(?![a-z])|thunfisch|crevette|garnele|shrimp|muschel|egli|zander|kabeljau|(?<![a-z])ente(?![a-z])/i],
  ["milch", /milch|rahm|butter|joghurt|jogurt|quark|käse|mozzarella|parmesan|gruyère|greyerzer|sbrinz|pecorino|feta|ricotta|mascarpone|cr[eè]me|sahne|schmand|halloumi|raclette|tofu|(?<![a-zäöü])ei(er|gelb|weiss)?(?![a-zäöü])/i],
  ["vorrat", /(?<!p)reis|risotto|teigwaren|pasta|spaghetti|penne|nudel|tagliatelle|gnocchi|linsen|couscous|polenta|bulgur|quinoa|hafer|griess|hörnli|makkaroni|magronen|lasagne|dose/i],
  ["frisch", /zwiebel|schalotte|knoblauch|rüebli|karotte|möhre|kartoffel|tomate|gurke|salat|rucola|kohl|kabis|wirz|spinat|mangold|krautstiel|lauch|sellerie|fenchel|zucchetti|zucchini|aubergine|paprika|brokkoli|broccoli|romanesco|spargel|kürbis|rande|pastinake|radieschen|rettich|erbse|kefe|bohne|mais|artischocke|pilz|champignon|morchel|eierschwämm|ingwer|chili|kraut|kräuter|petersilie|peterli|schnittlauch|basilikum|thymian|rosmarin|salbei|dill|koriander|minze|estragon|bärlauch|kresse|sprosse|zitrone|limette|orange|mandarine|clementine|grapefruit|[aä]pfel|birne|banane|ananas|mango|avocado|traube|melone|pfirsich|aprikose|nektarine|zwetschge|pflaume|kirsche|feige|dattel|beere|rhabarber|quitte|granatapfel|kiwi|marroni|blüte|gemüse|frucht|früchte/i],
];

const PRESERVED_UNIT = /^(dose|glas|beutel)$/i;

function aisleOf(name: string, units: Iterable<string>): Aisle {
  const hit = RULES.find(([, re]) => re.test(name))?.[0] ?? "sonst";
  if ((hit === "frisch" || hit === "fleisch" || hit === "sonst") && [...units].some((u) => PRESERVED_UNIT.test(u))) return "vorrat";
  return hit;
}

// ---------------------------------------------------------------- Namen

/** Angaben fürs Rüsten. Beim Einkaufen sind sie egal. */
const PREP = /gehackt|geschnitten|gerieben|geraffelt|gehobelt|gepresst|zerdrückt|gewürfelt|gescheibelt|geviertelt|halbiert|entkernt|entsteint|geschält|gerüstet|gewaschen|abgetropft|abgespült|abgezupft|gezupft|zerzupft|zerkleinert|zerbröckelt|zerlassen|geschmolzen|verquirlt|verklopft|getrennt|gesiebt|geröstet|gekocht|weich|flüssig|zimmerwarm|raumtemperatur|kalt|lauwarm|würfel|streifen|scheiben|ringe|stücke|stängel|saft|schale|zesten|abrieb|nach (belieben|bedarf|geschmack)|zum |zur |für |grösse|ca\.|etwa|optional|\d/i;
const SIZE = /^(?:(?:etwas|wenig|einige|ca\.?|gestrichene[rsn]?|gehäufte[rsn]?|(?:mittel)?grosse[rsnm]?|(?:mittel)?große[rsnm]?|kleine[rsnm]?|mittlere[rsnm]?|dicke[rsnm]?|reife[rsnm]?|bio|frisch gemahlene[rsnm]?|frisch geriebene[rsnm]?)\s+)+/i;
const TEMPERATURE = /^(?:weiche|flüssige|kalte|warme|lauwarme|heisse|siedende|kochende|zimmerwarme|geschmolzene)[rsnm]?\s+(?=\S*(?:butter|milch|wasser|rahm)$)/i;
const WATER = /^(?:(?:heiss|kalt|warm|lauwarm|siedend|kochend|eiskalt)es\s+)?(?:salz)?wasser$/i;
const STAPLE = /^(?:(?:frisch gemahlener\s+)?(?:schwarzer\s+)?pfeffer|(?:meer|kräuter)?salz|muskat(?:nuss)?|paprika|zucker)$/i;

/** Ohne Rüstangaben und Zweck: "Zwiebel, fein gehackt" -> "Zwiebel", "Butter für die Form" -> "Butter" */
function forShop(name: string): string {
  const kept = name.replace(/\(([^)]*)\)/g, (all, inner: string) => (PREP.test(inner) || !inner.trim() ? "" : all));
  const [first, ...rest] = kept.split(/\s*,\s*/);
  return [first.replace(/\s+(?:zum|zur|für|nach)\s+.*$/i, ""), ...rest.filter((s) => s && !PREP.test(s))]
    .join(", ").replace(/\s+/g, " ").trim();
}

const stem = (word: string) => {
  const w = word.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ß/g, "ss").replace(/[^a-z0-9]/g, "");
  if (w === "eier") return "ei";
  return w.replace(/(?<=.{3})(?:en|ern|er|es|em|e|n|s)$/, "");
};
/** Frische Hefe und Trockenhefe bleiben getrennt, frischer Ingwer ist einfach Ingwer */
const bare = (name: string) =>
  name.replace(/^bio-/i, "").replace(SIZE, "").replace(TEMPERATURE, "").replace(/^frische[rsnm]?\s+(?!\S*hefe)/i, "");
const keyOf = (name: string) => name.split(" ").map(stem).filter(Boolean).join(" ");

/** Nur für Wörter, bei denen die Mehrzahl sicher stimmt */
const plural = (name: string) =>
  /^ei$/i.test(name) ? "Eier"
    : /apfel$/i.test(name) ? name.replace(/apfel$/, "äpfel").replace(/Apfel$/, "Äpfel")
    : /(zwiebel|kartoffel|tomate|zitrone|limette|orange|karotte|gurke|aubergine|schalotte|birne|banane|peperoncini|avocadoe|rande|feige|aprikose|zwetschge)$/i.test(name) ? `${name}n`
    : name;

// ---------------------------------------------------------------- Mengen

const MASS: Record<string, number> = { g: 1, gr: 1, gramm: 1, kg: 1000, mg: 0.001 };
const VOLUME: Record<string, number> = { ml: 1, cl: 10, dl: 100, l: 1000, liter: 1000, litre: 1000, litres: 1000 };
const SPOON: Record<string, number> = { tl: 5, kl: 5, teelöffel: 5, kaffeelöffel: 5, tsp: 5, el: 15, esslöffel: 15, tbsp: 15 };
const COUNT: [singular: string, plural: string, words: string][] = [
  ["Bund", "Bund", "bund bunde bünde bunch"], ["Dose", "Dosen", "dose dosen"], ["Zweig", "Zweige", "zweig zweige zweiglein sprig sprigs"],
  ["Blatt", "Blätter", "blatt blätter"], ["Scheibe", "Scheiben", "scheibe scheiben"], ["Tranche", "Tranchen", "tranche tranchen"],
  ["Pack", "Pack", "pck pkg pack packung packungen päckchen sachet sachets"], ["Tasse", "Tassen", "tasse tassen cup cups"],
  ["Glas", "Gläser", "glas gläser"], ["Zehe", "Zehen", "zehe zehen"], ["Stange", "Stangen", "stange stangen"],
  ["Briefchen", "Briefchen", "briefchen"], ["Kugel", "Kugeln", "kugel kugeln"], ["Rolle", "Rollen", "rolle rollen"],
  ["Flasche", "Flaschen", "flasche flaschen"], ["Kopf", "Köpfe", "kopf köpfe"], ["Würfel", "Würfel", "würfel"], ["", "", "stück stk st"],
];
const UNIT = new Map(COUNT.flatMap(([one, many, words]) => words.split(" ").map((w) => [w, { one, many }] as const)));
/** Zu wenig, um es neben einer richtigen Menge zu nennen */
const PINCH = /^(prisen?|pinch|msp|messerspitzen?|schuss|spritzer|tropfen)$/i;

const up = (n: number) => Math.ceil(n - 0.02);
const metric = (n: number, small: string, big: string) =>
  n >= 1000 ? `${formatAmount(n / 1000, big)} ${big}` : `${formatAmount(n, small)} ${small}`;

type Sum = { mass: number; volume: number; spoon: number; teaOnly: boolean; count: Map<string, number>; pinch: string | null };

function amountOf(s: Sum): string {
  const parts: string[] = [];
  if (s.mass) parts.push(metric(s.mass > 50 ? up(s.mass / 5) * 5 : s.mass, "g", "kg"));
  const volume = s.volume ? s.volume + s.spoon : 0;
  if (volume) parts.push(volume >= 100 && volume < 1000 ? `${formatAmount(volume / 100, "dl")} dl` : metric(volume, "ml", "l"));
  if (s.spoon && !s.volume) {
    const tea = s.teaOnly || s.spoon < 15;
    const half = Math.ceil((s.spoon / (tea ? 5 : 15)) * 2 - 0.05) / 2;
    parts.push(`${formatAmount(half, null)} ${tea ? "TL" : "EL"}`);
  }
  for (const [unit, n] of s.count) {
    const known = [...UNIT.values()].find((u) => u.one === unit);
    parts.push([up(n), up(n) === 1 ? known?.one ?? unit : known?.many ?? unit].filter(Boolean).join(" "));
  }
  return parts.length ? parts.join(" + ") : s.pinch ?? "";
}

// ---------------------------------------------------------------- Liste

export type ShopItem = { key: string; name: string; amount: string; aisle: Aisle; recipes: string[] };
export type ShopRecipe = { title: string; factor: number; ingredients: Ingredient[] };

export function shoppingItems(recipes: ShopRecipe[]): ShopItem[] {
  const map = new Map<string, { names: string[]; sum: Sum; recipes: string[] }>();
  for (const r of recipes) {
    for (const i of r.ingredients) {
      if ("group" in i) continue;
      // "Salz und Pfeffer" oder "Salz, Pfeffer, Muskat" sind mehrere Dinge
      const pieces = i.amount === null ? i.name.split(/\s*(?:,|&|\bund\b)\s*/).map((s) => s.replace(SIZE, "")).filter((s) => s && !/^nach /i.test(s)) : [];
      const names = pieces.length > 1 && pieces.every((s) => STAPLE.test(s)) ? pieces : [i.name];
      for (const raw of names) {
        let name = forShop(raw);
        let unit = i.unit?.toLowerCase() ?? "";
        if (/^knoblauchzehen?$/i.test(name.replace(SIZE, ""))) [name, unit] = ["Knoblauch", "zehe"];
        // "1 Briefchen Safran": Die Packung steht im Namen, weil sie beim Einlesen keine Einheit ist
        const pack = unit ? null : name.match(/^(briefchen|kugeln?|rollen?|flaschen?|k[oö]pfe?)\s+(.+)$/i);
        if (pack) [unit, name] = [pack[1].toLowerCase(), pack[2]];
        const plain = bare(name);
        if (!plain || WATER.test(plain)) continue;
        const key = keyOf(plain);
        let e = map.get(key);
        if (!e) map.set(key, e = { names: [], recipes: [], sum: { mass: 0, volume: 0, spoon: 0, teaOnly: true, count: new Map(), pinch: null } });
        e.names.push(name);
        if (!e.recipes.includes(r.title)) e.recipes.push(r.title);
        if (i.amount === null) continue;
        const n = (i.amountMax ?? i.amount) * r.factor;
        const s = e.sum;
        if (MASS[unit]) s.mass += n * MASS[unit];
        else if (VOLUME[unit]) s.volume += n * VOLUME[unit];
        else if (SPOON[unit]) {
          s.spoon += n * SPOON[unit];
          s.teaOnly &&= SPOON[unit] === 5;
        } else if (PINCH.test(unit)) s.pinch ??= `${up(n)} ${i.unit}`;
        else {
          const u = UNIT.get(unit)?.one ?? i.unit ?? "";
          s.count.set(u, (s.count.get(u) ?? 0) + n);
        }
      }
    }
  }
  return [...map].map(([key, e]) => {
    const same = e.names.every((n) => n === e.names[0]);
    const plain = e.names.map(bare);
    const pieces = up(e.sum.count.get("") ?? 0);
    // Wurde schon irgendwo die Mehrzahl geschrieben, ist das die längere Form
    const name = same ? e.names[0] : pieces > 1 ? plain.reduce((a, b) => (b.length > a.length ? b : a)) : plain[0];
    return {
      key, name: pieces > 1 || e.sum.mass ? plural(name) : name, amount: amountOf(e.sum), recipes: e.recipes,
      aisle: aisleOf(name, e.sum.count.keys()),
    };
  }).sort((a, b) => a.name.localeCompare(b.name, "de-CH"));
}

export const byAisle = (items: ShopItem[]) =>
  AISLES.map((a) => ({ ...a, items: items.filter((i) => i.aisle === a.id) })).filter((a) => a.items.length);
