import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { draftFromHtml, isInstagram, isoMinutes, isPrivateIp, isPublicUrl, mapCategories, parseYield, repairUmlauts } from "../supabase/functions/import-recipe/parse.ts";
import { agoText, matches, minutesText, parseMinutes, starsText } from "../src/lib/format.ts";
import { amountText, ingredientsToText, parseIngredient, parseIngredients } from "../src/lib/ingredients.ts";

const p = (s: string) => {
  const i = parseIngredient(s)!;
  return "group" in i ? i.group : [i.amount, i.amountMax ?? null, i.unit, i.name];
};

test("Zutaten lesen", () => {
  assert.deepEqual(p("200 g Mehl"), [200, null, "g", "Mehl"]);
  assert.deepEqual(p("200g Mehl"), [200, null, "g", "Mehl"]);
  assert.deepEqual(p("1.5 TL Salz"), [1.5, null, "TL", "Salz"]);
  assert.deepEqual(p("1,5 dl Milch"), [1.5, null, "dl", "Milch"]);
  assert.deepEqual(p("½ Bund Petersilie"), [0.5, null, "Bund", "Petersilie"]);
  assert.deepEqual(p("1 ½ EL Öl"), [1.5, null, "EL", "Öl"]);
  assert.deepEqual(p("1½ Zwiebeln"), [1.5, null, null, "Zwiebeln"]);
  assert.deepEqual(p("1 1/2 dl Wasser"), [1.5, null, "dl", "Wasser"]);
  assert.deepEqual(p("2-3 EL Zucker"), [2, 3, "EL", "Zucker"]);
  assert.deepEqual(p("2 bis 3 Rüebli"), [2, 3, null, "Rüebli"]);
  assert.deepEqual(p("0.5 Pck. Backpulver"), [0.5, null, "Pck", "Backpulver"]);
  assert.deepEqual(p("1 grosse Zwiebel"), [1, null, null, "grosse Zwiebel"]);
  assert.deepEqual(p("2 Lauchstangen"), [2, null, null, "Lauchstangen"]);
  assert.deepEqual(p("3 Ei(er), Grösse M"), [3, null, null, "Ei(er), Grösse M"]);
  assert.deepEqual(p("1 litre vegetable bouillon"), [1, null, "litre", "vegetable bouillon"]);
  assert.deepEqual(p("Salz"), [null, null, null, "Salz"]);
  assert.deepEqual(p("1'000 g Kartoffeln"), [1000, null, "g", "Kartoffeln"]);
  assert.equal(p("Für den Teig:"), "Für den Teig");
});

test("Zutaten überstehen Bearbeiten unverändert", () => {
  const text = "Teig:\n200 g Mehl\n1½ TL Salz\n⅓ Würfel Hefe\n2–3 EL Zucker\n1.25 dl Milch\nSalz\n3 Eier";
  assert.equal(ingredientsToText(parseIngredients(text)), text);
  const odd = parseIngredients("1.37 Tassen Reis");
  assert.deepEqual(parseIngredients(ingredientsToText(odd)), odd);
});

test("Mengen umrechnen", () => {
  const a = (s: string, f: number) => amountText(parseIngredient(s) as never, f);
  assert.equal(a("600 g Kalbshuft", 0.5), "300 g");
  assert.equal(a("1 Zwiebel", 1.5), "1½");
  assert.equal(a("1 EL Öl", 0.25), "¼ EL");
  assert.equal(a("2 dl Rahm", 1.25), "2.5 dl");
  assert.equal(a("2-3 EL Zucker", 2), "4–6 EL");
  assert.equal(a("1 Ei", 2 / 3), "⅔");
  assert.equal(a("250 g Mehl", 7 / 4), "438 g");
  assert.equal(a("Salz", 3), "");
});

test("Zeiten", () => {
  assert.equal(minutesText(95), "1 Std. 35 Min.");
  assert.equal(parseMinutes("1 Std. 35 Min."), 95);
  assert.equal(parseMinutes("1:30"), 90);
  assert.equal(parseMinutes("45"), 45);
  assert.equal(parseMinutes("1.5 h"), 90);
  assert.equal(parseMinutes("bald"), null);
  assert.equal(isoMinutes("PT1H30M"), 90);
  assert.equal(isoMinutes("P0Y0M0DT0H45M"), 45);
  assert.equal(agoText("2026-09-01T00:00:00Z", Date.parse("2026-12-29T00:00:00Z")), "vor 4 Monaten");
  assert.equal(starsText(9), "4.5");
  assert.equal(starsText(8), "4");
});

test("Suche ist tolerant bei Umlauten", () => {
  assert.ok(matches("Älplermagronen mit Käse", "alpler"));
  assert.ok(matches("Älplermagronen mit Käse", "aelpler kaese"));
  assert.ok(matches("Crème brûlée", "creme brulee"));
  assert.ok(!matches("Risotto", "pizza"));
  const salat = "Caprese Tomate Mozzarella Olivenöl Weissweinessig Preiselbeeren Eigelb";
  for (const q of ["Tomaten", "tomaten, mozzarella", "Tomaten und Öl", "Ei", "Eier", "weissw", "öl", "oel"]) assert.ok(matches(salat, q), q);
  for (const q of ["Reis", "Tomaten Reis", "Käse"]) assert.ok(!matches(salat, q), q);
  assert.ok(!matches("Reis, Eis", "ei"));
});

test("Rezeptdaten aus einer Webseite", () => {
  const html = `<html><head><meta property="og:site_name" content="Testküche">
  <script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage"},{"@type":["Recipe"],"name":"K&auml;sek&uuml;chlein",
  "recipeYield":["4","4 Personen"],"prepTime":"PT20M","cookTime":"PT25M","recipeCategory":"Vorspeise","image":[{"url":"/bild.jpg"}],
  "recipeIngredient":["200 g K&auml;se","2 Eier"],
  "recipeInstructions":[{"@type":"HowToSection","name":"Guss","itemListElement":[{"@type":"HowToStep","text":"<p>Eier verquirlen.</p>"}]},{"@type":"HowToStep","name":"Schritt 2","text":"Backen."}]}]}</script></head></html>`;
  const d = draftFromHtml(html, "https://www.beispiel.ch/rezept/1")!;
  assert.equal(d.title, "Käseküchlein");
  assert.deepEqual([d.servings, d.servingsUnit, d.prepMinutes, d.totalMinutes], [4, "Personen", 20, 45]);
  assert.deepEqual(d.ingredients, ["200 g Käse", "2 Eier"]);
  assert.deepEqual(d.steps, ["Guss:", "Eier verquirlen.", "Backen."]);
  assert.deepEqual(d.categories, ["vorspeise"]);
  assert.equal(d.imageUrl, "https://www.beispiel.ch/bild.jpg");
  assert.equal(d.sourceName, "Testküche");
  assert.equal(draftFromHtml("<html>nichts</html>", "https://a.ch/"), null);
});

test("Portionen und Kategorien", () => {
  assert.deepEqual(parseYield("Für 4-6 Personen"), { servings: 4, unit: "Personen" });
  assert.deepEqual(parseYield(12), { servings: 12, unit: null });
  assert.deepEqual(parseYield("ca. 24 Stück"), { servings: 24, unit: "Stück" });
  assert.deepEqual(mapCategories("Hauptgericht, Znacht"), ["hauptgang"]);
});

test("Instagram-Links werden erkannt und nie abgefragt", () => {
  for (const u of ["https://www.instagram.com/reel/Abc_1-2/?igsh=x", "https://instagram.com/p/Abc/", "http://instagr.am/p/x"]) assert.ok(isInstagram(u), u);
  for (const u of ["https://fooby.ch/?x=instagram.com/", "https://notinstagram.com/p/x", "https://instagram.com.boese.ch/"]) assert.ok(!isInstagram(u), u);
});

test("Import fragt keine internen Adressen ab", () => {
  for (const u of ["http://localhost/", "http://127.0.0.1/", "http://169.254.169.254/x", "http://[::1]/", "file:///etc/passwd",
    "http://2130706433/", "http://a.internal/", "https://user:pw@fooby.ch/", "http://fooby.ch:8080/", "ftp://fooby.ch/"]) {
    assert.equal(isPublicUrl(u), null, u);
  }
  assert.ok(isPublicUrl("https://fooby.ch/de/rezepte"));
  for (const ip of ["10.0.0.1", "192.168.1.1", "172.20.0.1", "169.254.169.254", "::1", "fd00::1", "::ffff:10.0.0.1"]) assert.ok(isPrivateIp(ip), ip);
  assert.ok(!isPrivateIp("185.170.88.121"));
});

test("Stylesheet: jede Klammer ist geschlossen", () => {
  // Eine offene @media-Klammer bricht den Build nicht, schaltet aber den Rest des Designs ab
  const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.equal(css.split("{").length, css.split("}").length);
});

test("Umlaute zurückholen, wenn die Texterkennung sie weggelassen hat", () => {
  const back = (s: string) => repairUmlauts(s.split("\n")).join("\n");
  assert.equal(back(`Kuerbisbrot
KUERBIS
QUELLSTUECK
Wasser (ca. 35 C)
Kuemmel, im Moerser gerieben
Zuerst das Anstellgut zum Sauerteig in eine Schuessel geben, eventuell aufschlaemmen und mit neuem Mehl verruehren.
Die Kerne ueber Nacht quellen lassen, dann die Ofentuer oeffnen und in der Küchenmaschine schuetteln.
Den Ofen auf 250 C vorheizen, das Baguette auf ein abgekuehltes Blech stuerzen und aktuell teuer anzuenden.
Aepfel und Oel fuellen, abfuellen, Zuercher Roesti, gross, Fluessigkeit, Paella, Boeuf, Fondue, Fonduetopf`), `Kürbisbrot
KÜRBIS
QUELLSTÜCK
Wasser (ca. 35 °C)
Kümmel, im Mörser gerieben
Zuerst das Anstellgut zum Sauerteig in eine Schüssel geben, eventuell aufschlämmen und mit neuem Mehl verrühren.
Die Kerne über Nacht quellen lassen, dann die Ofentür öffnen und in der Küchenmaschine schütteln.
Den Ofen auf 250 °C vorheizen, das Baguette auf ein abgekühltes Blech stürzen und aktuell teuer anzünden.
Äpfel und Öl füllen, abfüllen, Zürcher Rösti, gross, Flüssigkeit, Paella, Boeuf, Fondue, Fonduetopf`);
  // Was stimmt, bleibt. Nur ß wird zu ss.
  for (const s of ["Müesli mit Güggeli und Rüebli\nPaella\nZuerst das Boeuf\nSoeben\nManuela", "Blue cheese with potatoes\nTuesday stew\nPuerto Rico\nGluess", "Kürbis mit Kuemmel und Öl"]) assert.equal(back(s), s);
  assert.equal(back("Süße Soße"), "Süsse Sosse");
});
