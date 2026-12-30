import assert from "node:assert/strict";
import { test } from "node:test";
import { shakeDetector } from "../src/lib/shakeDetector.ts";
import { type ShoppingState, withWeek } from "../src/lib/shoppingState.ts";
import { addDays, dayText, daysFrom, freeDay, isDay, isoDay, mondayOf, monthText, nearText, weekName, weekText } from "../src/lib/week.ts";

test("Wochen und Tage", () => {
  assert.equal(isoDay(new Date(2026, 11, 30, 23, 59)), "2026-12-30");
  assert.equal(mondayOf("2026-12-30"), "2026-12-28");
  assert.equal(mondayOf("2027-01-03"), "2026-12-28", "Sonntag gehört zur Woche davor");
  assert.equal(mondayOf("2027-01-04"), "2027-01-04");
  assert.deepEqual(daysFrom("2026-12-28").slice(-2), ["2027-01-02", "2027-01-03"]);
  assert.equal(addDays("2027-03-27", 1), "2027-03-28", "Zeitumstellung");
  assert.equal(addDays("2027-03-28", 1), "2027-03-29", "Zeitumstellung");
  assert.equal(addDays("2027-10-31", 1), "2027-11-01", "Zeitumstellung");
  assert.equal(dayText("2026-12-31"), "Donnerstag, 31. Dezember");
  assert.equal(nearText("2026-12-31", "2026-12-30"), "Morgen");
  assert.equal(weekText("2026-12-28"), "28. Dezember bis 3. Januar");
  assert.equal(weekText("2027-01-04"), "4. bis 10. Januar");
  assert.equal(monthText("2026-12-28"), "Dezember / Januar");
  assert.equal(monthText("2027-01-04"), "Januar");
  assert.equal(weekName("2027-01-04", "2026-12-30"), "Nächste Woche");
  assert.ok(isDay("2027-01-04") && !isDay("2027-13-44") && !isDay("quatsch") && !isDay(null));
});

test("Freier Tag: nie in der Vergangenheit, nie doppelt", () => {
  const taken = new Set(["2026-12-30", "2027-01-01"]);
  assert.equal(freeDay("2026-12-28", (d) => taken.has(d), "2026-12-30"), "2026-12-31");
  assert.equal(freeDay("2027-01-04", (d) => taken.has(d), "2026-12-30"), "2027-01-04");
  assert.equal(freeDay("2026-12-28", (d) => d !== "2026-12-29", "2026-12-30"), null);
});

test("Wochenplan auf die Einkaufsliste legen", () => {
  const empty: ShoppingState = { recipes: {}, done: {}, extra: [] };
  const old: ShoppingState = { recipes: { a: 1, x: 2 }, done: { mehl: "1 kg" }, extra: [{ id: "1", text: "Servietten", done: false }, { id: "2", text: "Kerzen", done: true }] };
  assert.deepEqual(withWeek(empty, "2027-01-04", { a: 2, b: 1 }, true).recipes, { a: 2, b: 1 });
  const replaced = withWeek(old, "2027-01-04", { a: 1 }, true);
  assert.deepEqual([replaced.recipes, replaced.done, replaced.extra.map((e) => e.text)], [{ a: 1 }, {}, ["Servietten"]]);
  const added = withWeek(old, "2027-01-04", { a: 1, b: 1 }, false);
  assert.deepEqual([added.recipes, added.done], [{ a: 2, x: 2, b: 1 }, { mehl: "1 kg" }]);
  // Dieselbe Woche nochmals: 1.5-fache Portionen von a und Haken bleiben, b fällt weg, c kommt dazu, x war von Hand
  const again = withWeek({ ...old, recipes: { a: 1.5, b: 1, x: 2 }, week: { monday: "2027-01-04", counts: { a: 1, b: 1 } } }, "2027-01-04", { a: 2, c: 1 }, true);
  assert.deepEqual([again.recipes, again.done], [{ x: 2, a: 3, c: 1 }, { mehl: "1 kg" }]);
});

test("Schütteln erkennen, Gehen und Hinlegen nicht", () => {
  const run = (f: (t: number) => [number, number, number], ms: number) => {
    const detect = shakeDetector();
    let hits = 0;
    for (let t = 0; t < ms; t += 16) if (detect(...f(t), t)) hits++;
    return hits;
  };
  const wave = (hz: number, t: number) => Math.sin((t / 1000) * hz * 2 * Math.PI);
  assert.equal(run((t) => [t > 300 ? 25 * wave(4, t) : 0, 0, 9.8], 1700), 1, "kräftig hin und her");
  assert.equal(run((t) => [0, 5 * wave(2, t), 9.8 + 4 * wave(2, t)], 10000), 0, "gehen");
  assert.equal(run((t) => [0, 0, t > 500 && t < 540 ? 40 : 9.8], 3000), 0, "auf den Tisch legen");
  assert.equal(run((t) => (t < 1000 ? [0, 9.8, 0] : [0, 0, 9.8]), 3000), 0, "drehen");
  assert.ok(run((t) => [25 * wave(4, t), 0, 9.8], 6000) <= 4, "nicht pausenlos");
});
