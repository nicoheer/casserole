import assert from "node:assert/strict";
import { test } from "node:test";
import { cookbookPlan } from "../src/lib/cookbook.ts";
import { parseIngredients } from "../src/lib/ingredients.ts";
import { byAisle, shoppingItems } from "../src/lib/shopping.ts";
import type { Recipe } from "../src/lib/types.ts";

const list = (...texts: (string | [string, number])[]) =>
  shoppingItems(texts.map((t, n) => {
    const [text, factor] = typeof t === "string" ? [t, 1] : t;
    return { title: `R${n + 1}`, factor, ingredients: parseIngredients(text) };
  }));
const lines = (...t: (string | [string, number])[]) => list(...t).map((i) => [i.amount, i.name].filter(Boolean).join(" "));

test("Gleiche Zutaten zusammenzählen", () => {
  assert.deepEqual(lines("1 Zwiebel, fein gehackt", "2 Zwiebeln"), ["3 Zwiebeln"]);
  assert.deepEqual(lines("1 grosse Zwiebel", "1 Zwiebel"), ["2 Zwiebeln"]);
  assert.deepEqual(lines("800 g Mehl", "0.5 kg Mehl"), ["1.3 kg Mehl"]);
  assert.deepEqual(lines("1 dl Rahm", "250 ml Rahm"), ["3.5 dl Rahm"]);
  assert.deepEqual(lines("1 Ei", "3 Eier", "2 Eier, verquirlt"), ["6 Eier"]);
  assert.deepEqual(lines("2 Knoblauchzehen, gepresst", "1 Zehe Knoblauch"), ["3 Zehen Knoblauch"]);
  assert.deepEqual(lines("1 Apfel", "1 Apfel"), ["2 Äpfel"]);
  assert.deepEqual(lines("100 g Butter, weich", "50 g kalte Butter", "Butter für die Form"), ["150 g Butter"]);
  assert.deepEqual(lines("1 EL Olivenöl", "2 TL Olivenöl"), ["2 EL Olivenöl"]);
  assert.deepEqual(lines("1 dl Olivenöl", "2 EL Olivenöl"), ["1.3 dl Olivenöl"]);
  assert.deepEqual(lines("200 g Tomaten", "2 Tomaten"), ["200 g + 2 Tomaten"]);
});

test("Verschiedenes bleibt getrennt", () => {
  assert.deepEqual(lines("1 TL Trockenhefe", "20 g frische Hefe").sort(), ["1 TL Trockenhefe", "20 g frische Hefe"].sort());
  assert.deepEqual(lines("1 rote Zwiebel", "1 Zwiebel").length, 2);
  assert.deepEqual(lines("100 g Mandeln", "100 g gemahlene Mandeln").length, 2);
  assert.deepEqual(lines("1 Ei", "200 g Eis").length, 2);
  assert.deepEqual(lines("Tomaten (Dose)", "2 Tomaten").length, 2);
});

test("Mengen zum Einkaufen", () => {
  assert.deepEqual(lines("1 Briefchen Safran", "1 Briefchen Safran"), ["2 Briefchen Safran"]);
  assert.deepEqual(lines("½ Bund Petersilie"), ["1 Bund Petersilie"]);
  assert.deepEqual(lines(["1 Zwiebel", 1.5]), ["2 Zwiebeln"]);
  assert.deepEqual(lines(["250 g Champignons", 1.25]), ["315 g Champignons"]);
  assert.deepEqual(lines(["2-3 EL Zucker", 2]), ["6 EL Zucker"]);
  assert.deepEqual(lines("1 l Wasser\n3 dl heisses Wasser\nSalzwasser"), []);
  assert.deepEqual(lines("wenig Salz, Pfeffer, nach Bedarf"), ["Pfeffer", "Salz"]);
  assert.deepEqual(lines("1 kg Tomate"), ["1 kg Tomaten"]);
  assert.deepEqual(lines("1 Bio-Zitrone", "1 Zitrone"), ["2 Zitronen"]);
  assert.deepEqual(lines("1 Dose gehackte Tomaten (ca. 400 g)", "1 Dose gehackte Tomaten (ca. 400 g)"), ["2 Dosen gehackte Tomaten"]);
  assert.deepEqual(lines("Salz und Pfeffer", "1 Prise Salz", "½ TL Salz").sort(), ["Pfeffer", "½ TL Salz"].sort());
  assert.deepEqual(lines("Teig:\n2 Dosen Pelati\n1 Dose Pelati"), ["3 Dosen Pelati"]);
  assert.deepEqual(list("1 Lauch", "1 Lauch", "1 Lauch")[0].recipes, ["R1", "R2", "R3"]);
});

test("Nach Abteilung sortieren", () => {
  const aisle = (name: string) => list(name)[0].aisle;
  const cases: Record<string, string> = {
    "1 Butternut": "frisch", "100 g Butter": "milch", "1 dl Weisswein": "getraenk", "1 EL Weissweinessig": "gewuerz", "Olivenöl": "gewuerz",
    "100 g Oliven": "vorrat", "3 EL Erdnussöl": "gewuerz", "Sardellen in Öl": "vorrat", "1 Prise Muskatnuss": "gewuerz", "50 g Baumnüsse": "backen", "2 dl Kokosmilch": "vorrat", "3 EL Tomatenpüree": "vorrat",
    "400 g Rindfleisch": "fleisch", "500 g Fleischtomaten": "frisch", "1 Dose Tomaten": "vorrat", "4 Eier": "milch", "1 dl Zitronensaft": "frisch",
    "300 g Risottoreis": "vorrat", "200 g Preiselbeeren": "frisch", "8 dl Gemüsebouillon": "vorrat", "1 TL Backpulver": "backen", "1 Briefchen Safran": "gewuerz",
    "1 TL Paprikapulver": "gewuerz", "2 Peperoni": "frisch", "120 g Haferflocken": "vorrat", "200 g Geschnetzeltes": "fleisch", "1 Rolle Backpapier": "sonst", "150 g Frischkäse mit Pfeffer": "milch",
    "2 Teebeutel Pfefferminze": "getraenk", "1 Bund Pfefferminze": "frisch", "50 g getrocknete Tomaten in Öl": "vorrat", "1 roter Chicorée": "frisch",
    "200 g Burrata": "milch", "1 EL Agavensirup": "backen", "2 EL Röstzwiebeln": "vorrat",
  };
  for (const [name, want] of Object.entries(cases)) assert.equal(aisle(name), want, name);
  assert.deepEqual(byAisle(list("Salz\n1 Lauch\n4 Eier")).map((a) => a.id), ["frisch", "milch", "gewuerz"]);
});

test("Kochbuch nach Jahreszeit und Gang", () => {
  const r = (title: string, ingredients: string, ...categories: string[]) =>
    ({ id: title, title, categories, seasons: null, ingredients: parseIngredients(ingredients) }) as unknown as Recipe;
  const { body, contents } = cookbookPlan([
    r("Zopf", "500 g Mehl", "gebaeck"), r("Kürbissuppe", "800 g Kürbis", "suppe"), r("Kürbiskuchen", "800 g Kürbis", "dessert"),
    r("Apfelsalat", "2 Äpfel", "dessert", "salat"), r("Spargelrisotto", "500 g Spargel", "hauptgang"), r("Bouillon", "Salz"),
  ]);
  const flat = (parts: typeof body) => parts.map((p) => [p.label, p.courses.map((c) => [c.label, c.recipes.map((x) => x.title)])]);
  const autumn = [["Suppe", ["Kürbissuppe"]], ["Salat", ["Apfelsalat"]], ["Dessert", ["Kürbiskuchen"]]];
  assert.deepEqual(flat(body), [["Frühling", [["Hauptgang", ["Spargelrisotto"]]]], ["Herbst", autumn], ["Immer", [["Gebäck", ["Zopf"]], ["Ohne Gang", ["Bouillon"]]]]]);
  assert.deepEqual(flat(contents).map((x) => x[0]), ["Frühling", "Herbst", "Winter", "Immer"]);
  assert.deepEqual(flat(contents)[2], ["Winter", autumn]);
});
