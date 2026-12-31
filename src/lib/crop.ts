/** Ausschnitt eines Bildes, alle Werte als Anteil von Breite und Höhe (0 bis 1) */
export type Area = { x: number; y: number; w: number; h: number };
export const WHOLE: Area = { x: 0, y: 0, w: 1, h: 1 };
const MIN = 0.08;

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

export const isWhole = (a: Area) => a.w > 0.995 && a.h > 0.995;

/**
 * Der grösste Ausschnitt in fester Form aus der Mitte von a.
 * shape: Breite durch Höhe, gemessen in Anteilen des Bildes. Ohne shape bleibt a, wie es ist.
 */
export function fitShape(a: Area, shape?: number): Area {
  if (!shape) return a;
  const w = Math.min(a.w, a.h * shape);
  const h = w / shape;
  return { x: a.x + (a.w - w) / 2, y: a.y + (a.h - h) / 2, w, h };
}

export const move = (a: Area, dx: number, dy: number): Area =>
  ({ ...a, x: clamp(a.x + dx, 0, 1 - a.w), y: clamp(a.y + dy, 0, 1 - a.h) });

/** Zieht an einer Ecke oder Kante. hx, hy: -1 links/oben, 1 rechts/unten, 0 bleibt. Die Gegenseite steht fest. */
export function resize(a: Area, hx: number, hy: number, dx: number, dy: number, shape?: number): Area {
  const maxW = hx < 0 ? a.x + a.w : 1 - a.x;
  const maxH = hy < 0 ? a.y + a.h : 1 - a.y;
  let w = hx ? clamp(a.w + hx * dx, Math.min(MIN, maxW), maxW) : a.w;
  let h = hy ? clamp(a.h + hy * dy, Math.min(MIN, maxH), maxH) : a.h;
  if (shape) {
    // Es zählt die Richtung, in die stärker gezogen wird
    const wanted = Math.abs(w - a.w) >= Math.abs(h - a.h) * shape ? w : h * shape;
    w = clamp(wanted, Math.min(MIN * Math.max(1, shape), maxW, maxH * shape), Math.min(maxW, maxH * shape));
    h = w / shape;
  }
  return { x: hx < 0 ? a.x + a.w - w : a.x, y: hy < 0 ? a.y + a.h - h : a.y, w, h };
}
