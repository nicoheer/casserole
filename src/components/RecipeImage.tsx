import type { CSSProperties } from "react";
import { categoryColor } from "../lib/categories.ts";
import { thumbPath, useImage } from "../lib/images.ts";
import { Pot } from "./Pot.tsx";

/** Das Rezeptfoto als Rechteck. Ohne Foto steht dort eine Casserole in der Farbe der Kategorie. */
export function RecipeImage({ categories = [], path = null, url = null, large, style }: {
  categories?: string[]; path?: string | null; url?: string | null; large?: boolean; style?: CSSProperties;
}) {
  const thumb = useImage(path && thumbPath(path));
  const full = useImage(large ? path : null);
  const src = url ?? (large ? full ?? thumb : thumb);
  const empty = !url && !path;
  return (
    <span className={`photo${empty ? " photo-empty" : ""}`} style={{ "--pot": categoryColor(categories), ...style } as CSSProperties} aria-hidden="true">
      {empty && <Pot categories={categories} />}
      {src && <img src={src} alt="" loading={large ? "eager" : "lazy"} decoding="async" draggable={false} />}
    </span>
  );
}
