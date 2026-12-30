import { fold } from "./format.ts";
import type { Ingredient, Recipe } from "./types.ts";

// Vegetarisch heisst hier: kein Fleisch, kein Fisch, keine Meeresfrüchte, keine Gelatine. Eier und Milchprodukte sind erlaubt.
// Gesucht wird in umlautfreier Kleinschrift (fold): "Hühnerbrust" ist "huehnerbrust".

/** Klingt nach Fleisch oder Fisch, ist aber keines */
const HARMLESS = /fleischtomate\w*|(frucht|kokos|kuerbis|tomaten|avocado)fleisch|fleischlos\w*|hirschhornsalz|austern ?-?(pilz|seitling|sauce,? vegan)\w*|(huehner|wachtel|enten)-?ei(er)?\b|butterschmalz|muschel-?(nudel|pasta)\w*|(kohl|sellerie|gemuese|kuerbis)-?steaks?|gemuese-?(schnitzel|plaetzli)|burger-?(broetchen|broetli|bun)s?|bratbutter/g;
/** Ersatzprodukte: "veganer Speck", "Soja-Geschnetzeltes" */
const REPLACED = /vegan|\bvegi|\bveggie|vegetar|pflanzlich|\bsoja(?!sauce)|\btofu|seitan|tempeh|planted|quorn/;
const MEAT = new RegExp([
  // Fleisch und Geflügel
  "fleisch|kalb|schwein|(?<!f)lamm|\\brind(s|er|\\b)|poulet|\\bhuhn|huehn|suppenhuhn|haehnchen|haehnli|gueggeli|geflueg|truthahn|\\btrute|\\bpute|kaninchen|wachtel|\\bfasan|\\bbison\\b|hirsch|\\bgams|gaemse",
  "\\breh(\\b|ruecken|pfeffer|schnitzel|keule|filet)|\\bhasen?(\\b|pfeffer|ruecken|keule)|\\benten?(\\b|brust|schenkel|keule|fett|leber)|\\bgans\\b|\\bgaense",
  "geschnetzelt|hackbraten|sauerbraten|\\bbraten(sauce|jus)|\\bschnitzel\\b|\\bplaetzli|entrecote|cordon bleu|steak|\\bhamburger\\b|\\bleber(li)?\\b|kutteln|mark(bein|knochen)|suppenknochen|(?<!butter)schmalz|\\bfleischvoegel",
  // Wurst und Geräuchertes
  "wurst|wuerst|cervelat|salami|chorizo|schinken|speck|pancetta|guanciale|prosciutto|\\bcoppa\\b|bresaola|mortadella|landjaeger|luganig|salsiz|salsiccia|\\bbacon|\\blardo\\b|mostbroeckli|aufschnitt|chipolata|merguez|\\bnduja",
  // Fisch und Meeresfrüchte
  "fisch|lachs|forelle|\\begli|felchen|\\bzander|\\bhecht|dorsch|kabeljau|\\bthon|\\btuna|sardelle|sardine|anchovi|anchois|\\bhering|matjes|makrele|dorade|barsch|seeteufel|seezunge|heilbutt|steinbutt|\\bscholle|saibling|\\bkarpfen|pangasius|kaviar",
  "crevette|krevette|garnele|shrimp|scampi|\\bgambas?\\b|\\bhummer\\b|languste|\\bkrebs|surimi|muschel|vongole|\\bauster|calamar|kalamar|pulpo|\\bsepia|octopus|meeresfruecht|seafood",
  // Würze und Bindemittel
  "gelatine|\\baspik|suelze|worcester|dashi|bonito",
  // Englische Rezepte
  "\\bbeef|\\bpork|chicken|\\bturkey|\\bham\\b|sausage|\\blamb\\b|\\bveal\\b|\\bduck\\b|salmon|anchov|prawn|\\bfish|gelatin",
].join("|"));

function isMeat(name: string): boolean {
  // "Hühner- oder Gemüsebouillon": Die fleischlose Wahl genügt
  const text = fold(name);
  if (REPLACED.test(text) || /\boder\b.*(gemuese|\bpilz)|gemuese\S* oder\b/.test(text)) return false;
  return MEAT.test(text.replace(HARMLESS, " "));
}

/** null: ohne Zutaten lässt es sich nicht sagen */
export function detectVegetarian(r: { title: string; ingredients: Ingredient[] }): { value: boolean | null; because?: string } {
  const names = r.ingredients.flatMap((i) => ("group" in i ? [] : [i.name]));
  const meat = names.find(isMeat);
  if (meat) return { value: false, because: meat.split(/[,(]/)[0].trim() };
  // Der Titel zählt mit: "Poulet im Ofen" mit "4 Brüstli" in der Zutatenliste
  if (isMeat(r.title)) return { value: false, because: r.title };
  return { value: names.length ? true : null };
}

const cache = new WeakMap<Recipe, boolean>();
export function isVegetarian(r: Recipe): boolean {
  let v = cache.get(r);
  if (v === undefined) cache.set(r, v = r.vegetarian ?? detectVegetarian(r).value ?? false);
  return v;
}
