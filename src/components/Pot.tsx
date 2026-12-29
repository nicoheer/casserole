import type { CSSProperties } from "react";
import { categoryColor } from "../lib/categories.ts";
import { thumbPath, useImage } from "../lib/images.ts";

type Props = {
  categories?: string[];
  imagePath?: string | null;
  imageUrl?: string | null;
  /** Vorschaubild reicht für die Übersicht */
  large?: boolean;
  className?: string;
  style?: CSSProperties;
};

/**
 * Eine Casserole von oben. Mit Foto ist sie offen, ohne Foto ist der Deckel drauf.
 * Die Farbe des Emails steht für die Kategorie.
 */
export function Pot({ categories = [], imagePath = null, imageUrl = null, large, className = "", style }: Props) {
  const thumb = useImage(imagePath && thumbPath(imagePath));
  const full = useImage(large ? imagePath : null);
  const src = imageUrl ?? (large ? full ?? thumb : thumb);
  const open = Boolean(imageUrl || imagePath);
  return (
    <span className={`pot ${className}`} style={{ "--pot": categoryColor(categories), ...style } as CSSProperties} aria-hidden="true">
      <svg viewBox="0 0 120 100">
        <path className="pot-handle" d="M18 35C-1 30-1 70 18 65M102 35c19-5 19 35 0 30" />
        <circle className="pot-body" cx="60" cy="50" r="48" />
        {open ? (
          <circle className="pot-inside" cx="60" cy="50" r="43.500" />
        ) : (
          <>
            <circle className="pot-lid" cx="60" cy="50" r="43.500" />
            <circle className="pot-lid-ring" cx="60" cy="50" r="31" />
            <circle className="pot-knob" cx="60" cy="50" r="9.500" />
            <path className="pot-shine" d="M31 38a31 31 0 0 1 17-16.500" />
          </>
        )}
      </svg>
      {src && <img src={src} alt="" loading={large ? "eager" : "lazy"} decoding="async" draggable={false} />}
    </span>
  );
}
