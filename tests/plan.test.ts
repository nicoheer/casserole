import assert from "node:assert/strict";
import { test } from "node:test";
import { addOps, applyOps, diffPlan, EMPTY_PLAN, type Pending, type PlanState, upgradePlan } from "../src/lib/planState.ts";

const base: PlanState = { days: { "2027-01-04": ["a"], "2027-01-05": ["b"] }, recipes: { a: 1 }, done: { mehl: "1 kg", salz: "" }, extra: [{ id: "1", text: "Reis", done: false }] };

test("Änderungen erkennen und wieder anwenden", () => {
  const next: PlanState = {
    days: { "2027-01-04": ["b", "a", "d"], "2027-01-06": ["c"] }, recipes: { a: 1.5, b: 2 }, done: { salz: "", ei: "3" },
    extra: [{ id: "1", text: "Reis", done: true }, { id: "2", text: "Brot", done: false }], week: { monday: "2027-01-04", counts: { a: 1 } },
  };
  const ops = diffPlan(base, next);
  // Neues kommt am selben Tag hinten dazu
  assert.deepEqual(applyOps(base, ops), { ...next, days: { "2027-01-04": ["a", "b", "d"], "2027-01-06": ["c"] } });
  assert.deepEqual(applyOps(next, diffPlan(next, base)), base);
  assert.equal(diffPlan(base, base).length, 0);
  assert.deepEqual(diffPlan(base, { ...base, done: { ...base.done, ei: "" } }), [{ k: "done", id: "ei", v: "" }], "Haken bei Zutat ohne Menge");
});

test("Zwei Personen gleichzeitig: beide Änderungen bleiben", () => {
  const anna = diffPlan(base, { ...base, done: { ...base.done, ei: "3" } });
  const beat = applyOps(base, diffPlan(base, { ...base, done: { ...base.done, reis: "1 kg" }, days: { ...base.days, "2027-01-07": ["d"] } }));
  const both = applyOps(beat, anna);
  assert.deepEqual([both.done, both.days["2027-01-07"]], [{ mehl: "1 kg", salz: "", ei: "3", reis: "1 kg" }, ["d"]]);
});

test("Wartende Änderungen: für jeden Wert zählt die letzte", () => {
  let w = addOps([], [{ k: "done", id: "ei", v: "3" }, { k: "menu", id: "2027-01-04 a", v: null }]);
  w = addOps(w, [{ k: "done", id: "ei", v: null }]);
  assert.deepEqual(w.map((o) => [o.id, o.v, o.n]), [["2027-01-04 a", null, 2], ["ei", null, 3]]);
  assert.equal(new Set(w.map((o) => o.n)).size, w.length);
});

test("Mehrere Menüs: beide legen am selben Tag etwas dazu, eines verschwindet wieder", () => {
  const day = "2027-01-04";
  const anna = diffPlan(base, { ...base, days: { ...base.days, [day]: ["a", "x"] } });
  const beat = applyOps(base, diffPlan(base, { ...base, days: { ...base.days, [day]: ["a", "y"] } }));
  const both = applyOps(beat, anna);
  assert.deepEqual(both.days[day], ["a", "y", "x"]);
  assert.deepEqual(applyOps(both, anna).days[day], ["a", "y", "x"], "zweimal gesendet ändert nichts");
  assert.deepEqual(applyOps(both, diffPlan(both, { ...both, days: { ...both.days, [day]: ["y"] } })).days[day], ["y"]);
  assert.equal(day in applyOps(base, diffPlan(base, { ...base, days: { ...base.days, [day]: [] } })).days, false, "leerer Tag fällt weg");
});

test("Stand von früher mit einem Menü pro Tag wird übernommen, auch Ungesendetes", () => {
  const saved = {
    server: { ...EMPTY_PLAN, id: "p", days: { "2027-01-04": "a", "2027-01-05": "b" } as unknown as PlanState["days"] },
    waiting: [{ k: "day", id: "2027-01-05", v: null, n: 1 }, { k: "day", id: "2027-01-06", v: "c", n: 2 }, { k: "done", id: "ei", v: "3", n: 3 }, { k: "day", id: "2027-01-09", v: null, n: 4 }] as unknown as Pending[],
  };
  const now = upgradePlan(saved);
  assert.deepEqual(applyOps(now.server, now.waiting).days, { "2027-01-04": ["a"], "2027-01-06": ["c"] });
  assert.deepEqual(now.waiting.map((o) => [o.k, o.n]), [["menu", 1], ["menu", 2], ["done", 3]]);
  assert.deepEqual(upgradePlan(now), now);
});
