import assert from "node:assert/strict";
import { test } from "node:test";
import { detectVegan, detectVegetarian } from "../src/lib/vegetarian.ts";

const veg = (name: string, title = "Rezept") => detectVegetarian({ title, ingredients: [{ amount: null, amount_max: null, unit: null, name } as never] }).value;

test("Fleisch, Fisch und Gelatine werden erkannt", () => {
  for (const n of ["Kalbsgeschnetzeltes", "Hackfleisch, gemischt", "Rindsfilet", "Rinderbouillon", "Pouletbrüstli", "Hühnerbouillon", "Speckwürfeli", "Rohschinken", "Lammgigot",
    "Entenbrust", "Hasenpfeffer", "Rehrücken", "Cervelats", "Bratwürste", "Lachsfilet", "Eglifilets", "Thon aus der Dose", "Sardellenfilets", "Crevetten", "Jakobsmuscheln", "Austernsauce",
    "Fischsauce", "Worcestershiresauce", "Gelatineblätter", "Schweineschmalz", "chicken thighs", "Huhn", "Rinds- oder Kalbsfond"]) assert.equal(veg(n), false, n);
});
test("Ähnlich Klingendes bleibt vegetarisch", () => {
  for (const n of ["Fleischtomaten", "Fruchtfleisch der Avocado", "Haselnüsse", "Zimtrinde", "Parmesan ohne Rinde", "Austernpilze", "Hirse", "Hummus", "Flammkuchenteig", "Hühnereier", "Bratbutter",
    "Öl zum Braten", "frische Petersilie", "entsteinte Oliven", "gehackte Mandeln", "Gemüsebouillon", "Bouillon", "Hühner- oder Gemüsebouillon", "veganer Speck", "Tofu, geräuchert", "Hirschhornsalz",
    "Orangenfilets", "Butterschmalz", "Muschelnudeln", "Rahm", "Eier", "ganze Pfefferkörner", "Sojasauce", "Champignons", "Apfelschnitze", "Lebkuchengewürz", "Computer"]) assert.equal(veg(n), true, n);
});
test("Titel und fehlende Zutaten", () => {
  assert.equal(veg("4 Brüstli", "Poulet im Ofen"), false);
  assert.equal(veg("Linsen", "Veganer Hackbraten"), true);
  assert.equal(detectVegetarian({ title: "Omas Geheimnis", ingredients: [] }).value, null);
});

const vegan = (name: string, title = "Rezept") => detectVegan({ title, ingredients: [{ amount: null, amount_max: null, unit: null, name } as never] });
test("Ei, Milch und Honig sind nicht vegan", () => {
  for (const n of ["Ei", "Eier", "Eigelb", "Hühnereier", "Eiernudeln", "Milch", "Buttermilch", "Butter", "Nussbutter", "Halbrahm", "Sauerrahm", "Jogurt nature", "Magerquark", "Crème fraîche", "geriebener Gruyère",
    "Frischkäse mit Pfeffer", "Feta", "Halloumi", "Burrata piccola", "Honig", "Mayonnaise", "Pesto", "Bratbutter", "Butter oder Bratbutter", "heavy cream", "Speck"]) assert.equal(vegan(n), false, n);
});
test("Pflanzliches ist vegan", () => {
  for (const n of ["Kokosmilch light", "Kokosnussmilch", "Haferdrink", "Mandelmilch", "Soja-Rahm", "Sojadrink", "Erdnussbutter", "Kakaobutter", "Butternusskürbis", "Butternut", "Eierschwämmli", "Eisbergsalat", "Reis",
    "Honigmelone", "Margarine", "vegane Butter", "Butter oder Margarine", "Seidentofu", "Weissmehl", "Sojasauce", "Preiselbeeren", "Olivenöl", "Tahini", "Gemüsebouillon", "coconut milk", "Agavensirup"]) assert.equal(vegan(n), true, n);
  assert.equal(detectVegan({ title: "Omas Geheimnis", ingredients: [] }), false);
});
