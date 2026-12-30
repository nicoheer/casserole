let open: (() => void) | null = null;
/** Von überall ein zufälliges Rezept verlangen. Angezeigt wird es im Rahmen der App. */
export const openRandom = () => open?.();
export function onRandom(fn: () => void) {
  open = fn;
  return () => {
    if (open === fn) open = null;
  };
}
