import assert from "node:assert/strict";
import { test } from "node:test";
import { addOps, applyOps, diffPlan, type PlanState } from "../src/lib/planState.ts";

const base: PlanState = { days: { "2027-01-04": "a", "2027-01-05": "b" }, recipes: { a: 1 }, done: { mehl: "1 kg", salz: "" }, extra: [{ id: "1", text: "Reis", done: false }] };

test("Änderungen erkennen und wieder anwenden", () => {
  const next: PlanState = {
    days: { "2027-01-04": "b", "2027-01-06": "c" }, recipes: { a: 1.5, b: 2 }, done: { salz: "", ei: "3" },
    extra: [{ id: "1", text: "Reis", done: true }, { id: "2", text: "Brot", done: false }], week: { monday: "2027-01-04", counts: { a: 1 } },
  };
  const ops = diffPlan(base, next);
  assert.deepEqual(applyOps(base, ops), next);
  assert.deepEqual(applyOps(next, diffPlan(next, base)), base);
  assert.equal(diffPlan(base, base).length, 0);
  assert.deepEqual(diffPlan(base, { ...base, done: { ...base.done, ei: "" } }), [{ k: "done", id: "ei", v: "" }], "Haken bei Zutat ohne Menge");
});

test("Zwei Personen gleichzeitig: beide Änderungen bleiben", () => {
  const anna = diffPlan(base, { ...base, done: { ...base.done, ei: "3" } });
  const beat = applyOps(base, diffPlan(base, { ...base, done: { ...base.done, reis: "1 kg" }, days: { ...base.days, "2027-01-07": "d" } }));
  const both = applyOps(beat, anna);
  assert.deepEqual([both.done, both.days["2027-01-07"]], [{ mehl: "1 kg", salz: "", ei: "3", reis: "1 kg" }, "d"]);
});

test("Wartende Änderungen: für jeden Wert zählt die letzte", () => {
  let w = addOps([], [{ k: "done", id: "ei", v: "3" }, { k: "day", id: "2027-01-04", v: null }]);
  w = addOps(w, [{ k: "done", id: "ei", v: null }]);
  assert.deepEqual(w.map((o) => [o.id, o.v, o.n]), [["2027-01-04", null, 2], ["ei", null, 3]]);
  assert.equal(new Set(w.map((o) => o.n)).size, w.length);
});
