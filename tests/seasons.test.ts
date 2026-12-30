import assert from "node:assert/strict";
import { test } from "node:test";
import { parseIngredients } from "../src/lib/ingredients.ts";
import { currentSeason, recipeSeasons, seasonInfo, seasonsText } from "../src/lib/seasons.ts";

const s = (ingredients: string, title = "Rezept") =>
  recipeSeasons({ title, ingredients: parseIngredients(ingredients) }).seasons.map((x) => x[0]).join("");

test("Saison echter Rezepte", () => {
  assert.equal(s("2.5 EL Erdnussöl\n20 g Ingwer\n8 dl Gemüsebouillon\n1 Rüebli\n1 Pak Choi\n260 g Tofu nature\n0.5 Bund Koriander"), "fsh");
  assert.equal(s("2 EL Tomatenpüree\n170 g rote Linsen\n1 Dose gehackte Tomaten (ca. 400 g)\n1 TL scharfer Paprika\n1 Bio-Zitrone"), "", "Linsensuppe passt immer");
  assert.equal(s("1 rund ausgewallter Pizzateig\n1 roter Chicorée\n1 Birne"), "hw");
  assert.equal(s("500 g Chinakohl\n1 Bund Pfefferminze\n2 EL Röstzwiebeln"), "hw");
  assert.equal(s("1 kg Tomate\n1 kg Aubergine\n1 Bund Basilikum"), "sh");
  assert.equal(s("800 g Süsskartoffeln\n1 Dose gehackte Tomaten\n150 g Jungspinat\n1 roter Peperoncino"), "h");
  assert.equal(s("300 g Pfälzer Rüebli\n300 g Pastinaken\n300 g Randen\n2 EL Kernenmix"), "hw");
  assert.equal(s("800 g Zucchetti\n50 g Rucola\n50 g getrocknete Tomaten in Öl"), "sh");
  assert.equal(s("600 g Kalbshuft\n250 g weisse Champignons\n1 Zwiebel\n2 dl Weisswein"), "");
  assert.equal(s("250 g parsnips\n250 g celeriac\n2 apples\n300 g risotto rice"), "hw");
});

test("Verarbeitete Zutaten und falsche Freunde zählen nicht", () => {
  for (const line of ["2 EL Apfelessig", "3 dl Apfelsaft", "200 g Apfelmus", "50 g Kürbiskerne", "2 EL Kürbiskernöl", "1 TL Fenchelsamen", "4 Knoblauchzehen",
    "1 Bund Schnittlauch", "400 g Kichererbsen", "1 Dose Kidneybohnen", "250 g Wildreis", "2 EL Maizena", "100 g Hirse", "1 Glas Essiggurken", "200 g TK-Himbeeren",
    "500 g Spinat, tiefgekühlt", "2 cl Kirsch", "1 kg Kartoffeln", "2 EL Himbeerkonfitüre", "1 TL Paprika edelsüss", "2 EL Feigensenf", "50 g Traubenzucker",
    "1 Msp Hirschhornsalz", "1 Bund Lauchzwiebeln", "200 g Champignons", "1 Ananas", "1 pineapple", "4 Rehlinge"]) {
    assert.equal(s(line), "", line);
  }
});

test("Einzelne Zutaten", () => {
  const cases: Record<string, string> = {
    "500 g grüner Spargel": "f", "2 EL Bärlauch": "f", "300 g Cherrytomaten": "sh", "1 Granatapfel": "hw", "500 g Kürbis, Kerne entfernt": "hw",
    "1 Lauch": "hw", "500 g Äpfel": "hw", "300 g Kirschen": "s", "500 g Rehschnitzel": "h", "400 g Federkohl": "w", "2 rote Peperoni": "sh",
    "1 rote Paprika": "sh", "200 g Zuckermais": "sh", "300 g Grüne Bohnen": "sh", "1 kleiner Knollensellerie": "hw", "200 g Marroni": "hw",
  };
  for (const [line, want] of Object.entries(cases)) assert.equal(s(line), want, line);
});

test("Mehrere Zutaten: gemeinsame Saison, sonst die Mehrheit, sonst der Titel", () => {
  assert.equal(s("500 g Kürbis\n300 g Federkohl"), "w");
  assert.equal(s("500 g Rhabarber\n500 g Erdbeeren"), "fs");
  assert.equal(s("1 kg Tomaten\n1 Aubergine\n1 kleiner Knollensellerie"), "h");
  assert.equal(s("300 g Risottoreis", "Spargelrisotto"), "f");
});

test("Heutige Jahreszeit", () => {
  const at = (m: number) => currentSeason(new Date(2026, m - 1, 15));
  assert.deepEqual([12, 1, 2, 3, 5, 6, 8, 9, 11].map(at), ["winter", "winter", "winter", "fruehling", "fruehling", "sommer", "sommer", "herbst", "herbst"]);
});

test("Von Hand gewählte Saison geht vor", () => {
  const r = (seasons: unknown) => ({ title: "Kürbissuppe", ingredients: parseIngredients("1 kg Kürbis"), seasons }) as never;
  assert.equal(seasonsText(seasonInfo(r(null)).seasons), "Herbst, Winter");
  assert.equal(seasonsText(seasonInfo(r(undefined)).seasons), "Herbst, Winter");
  assert.equal(seasonsText(seasonInfo(r(["winter", "fruehling"])).seasons), "Frühling, Winter");
  assert.equal(seasonsText(seasonInfo(r([])).seasons), "Immer");
});
