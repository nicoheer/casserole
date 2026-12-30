import { type PointerEvent as Pointer, type MouseEvent, useLayoutEffect, useRef } from "react";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Seitwärts blättern mit dem Finger. Senkrecht scrollt die Seite wie gewohnt (touch-action: pan-y).
 * page: ändert sich beim Blättern. onSwipe bekommt 1 für weiter und -1 für zurück.
 */
export function useSwipe(page: string, onSwipe: (step: 1 | -1) => void) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; t: number; dx: number; on: boolean } | null>(null);
  const from = useRef(0);
  const swiped = useRef(false);

  // Die neue Seite kommt von der Seite herein, zu der gewischt wurde
  useLayoutEffect(() => {
    const el = ref.current!;
    el.style.transform = "";
    if (from.current && !calm()) el.animate([{ transform: `translateX(${from.current * 40}%)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 200, easing: "ease-out" });
    from.current = 0;
  }, [page]);

  const back = () => {
    const el = ref.current!;
    const dx = drag.current?.dx;
    drag.current = null;
    el.style.transform = "";
    if (dx && !calm()) el.animate([{ transform: `translateX(${dx}px)` }, { transform: "none" }], { duration: 160, easing: "ease-out" });
  };

  return {
    ref,
    onPointerDown(e: Pointer) {
      swiped.current = false;
      // Ganz am Rand gehört die Geste dem Handy (Zurück)
      if (e.pointerType === "mouse" || !e.isPrimary || e.clientX < 20 || e.clientX > innerWidth - 20) return;
      drag.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, dx: 0, on: false };
    },
    onPointerMove(e: Pointer) {
      const d = drag.current;
      if (!d || !e.isPrimary) return;
      const dx = e.clientX - d.x;
      if (!d.on) {
        if (Math.abs(e.clientY - d.y) > 12 && Math.abs(e.clientY - d.y) > Math.abs(dx)) return void (drag.current = null);
        if (Math.abs(dx) < 12) return;
        d.on = swiped.current = true;
        ref.current!.setPointerCapture(e.pointerId);
      }
      d.dx = dx;
      if (!calm()) ref.current!.style.transform = `translateX(${dx}px)`;
    },
    onPointerUp(e: Pointer) {
      const d = drag.current;
      if (!d?.on) return void (drag.current = null);
      const fast = Math.abs(d.dx) / Math.max(1, e.timeStamp - d.t) > 0.5;
      if (Math.abs(d.dx) < (fast ? 30 : 80)) return back();
      drag.current = null;
      const step = d.dx < 0 ? 1 : -1;
      from.current = step;
      onSwipe(step);
    },
    onPointerCancel: back,
    /** Nach dem Wischen soll nicht noch das Rezept unter dem Finger aufgehen */
    onClickCapture(e: MouseEvent) {
      if (!swiped.current) return;
      swiped.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
  };
}
