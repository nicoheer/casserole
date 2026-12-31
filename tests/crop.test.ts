import assert from "node:assert/strict";
import { test } from "node:test";
import { type Area, fitShape, move, resize, WHOLE } from "../src/lib/crop.ts";

const near = (a: Area, b: Area) => (["x", "y", "w", "h"] as const).forEach((k) => assert.ok(Math.abs(a[k] - b[k]) < 1e-9, `${k}: ${a[k]} statt ${b[k]}`));

test("Feste Form: grösster Ausschnitt aus der Mitte", () => {
  near(fitShape(WHOLE, 0.5), { x: 0.25, y: 0, w: 0.5, h: 1 });
  near(fitShape(WHOLE, 2), { x: 0, y: 0.25, w: 1, h: 0.5 });
  near(fitShape(WHOLE), WHOLE);
});

test("Verschieben bleibt im Bild", () => {
  near(move({ x: 0.2, y: 0.2, w: 0.5, h: 0.5 }, 0.9, -0.9), { x: 0.5, y: 0, w: 0.5, h: 0.5 });
});

test("Ziehen: Gegenseite steht fest, nicht über den Rand, nicht zu klein", () => {
  near(resize(WHOLE, -1, -1, 0.2, 0.3), { x: 0.2, y: 0.3, w: 0.8, h: 0.7 });
  near(resize({ x: 0.2, y: 0.2, w: 0.5, h: 0.5 }, 1, 0, 0.9, 0.9), { x: 0.2, y: 0.2, w: 0.8, h: 0.5 });
  near(resize({ x: 0.2, y: 0.2, w: 0.5, h: 0.5 }, -1, 1, 0.9, -0.9), { x: 0.62, y: 0.2, w: 0.08, h: 0.08 });
});

test("Ziehen in fester Form hält die Form und bleibt im Bild", () => {
  for (const shape of [0.5, 0.75, 1.6]) for (const hx of [-1, 1]) for (const hy of [-1, 1]) for (const dx of [-2, -0.1, 0.05, 2]) for (const dy of [-2, 0, 0.1, 2]) {
    const a = fitShape({ x: 0.2, y: 0.25, w: 0.6, h: 0.5 }, shape);
    const r = resize(a, hx, hy, dx, dy, shape);
    assert.ok(Math.abs(r.w / r.h - shape) < 1e-9);
    assert.ok(r.w > 0.05 && r.x > -1e-9 && r.y > -1e-9 && r.x + r.w < 1 + 1e-9 && r.y + r.h < 1 + 1e-9, JSON.stringify(r));
  }
});
