import type { CSSProperties } from "react";
import { categoryColor } from "../lib/categories.ts";

const HANDLES = "M18 44C-2 38-2 82 18 76M102 44c20-6 20 38 0 32";

/**
 * Die eine Casserole von oben, für Logo, Karten, Ladebild und den Erfassen-Knopf. Die rote hat immer einen
 * orangen Knopf (oder ein oranges Plus), die übrigen einen im hellen Ton ihrer Farbe. Farben in styles.css.
 * Dieselbe Zeichnung steckt in public/icon.svg und auf der Titelseite des PDF.
 */
const Drawing = ({ plus }: { plus?: boolean }) => (
  <>
    <path className="pot-handle" d={HANDLES} />
    <circle className="pot-body" cx="60" cy="60" r="48" />
    <g className="pot-lid">
      <circle className="pot-ring" cx="60" cy="60" r="38" />
      <path className="pot-shine" d="M34.500 49a28 28 0 0 1 14.500-14.500" />
      {plus ? <path className="pot-plus" d="M60 46.500v27M46.500 60h27" /> : <circle className="pot-knob" cx="60" cy="60" r="11" />}
    </g>
  </>
);

/** Die Farbe des Emails steht für die Kategorie */
export const Pot = ({ categories = [], className = "" }: { categories?: string[]; className?: string }) => {
  const color = categoryColor(categories);
  return (
    <span className={`pot ${className}`} data-red={color === "#b3141d" ? "" : undefined} style={{ "--pot": color } as CSSProperties} aria-hidden="true">
      <svg viewBox="-4 6 128 108"><Drawing /></svg>
    </span>
  );
};

export const Logo = ({ size }: { size: number }) => (
  <svg className="pot-art" data-red="" width={size} height={size} viewBox="-4 -4 128 128" aria-hidden="true"><Drawing /></svg>
);

/** Der Erfassen-Knopf: dieselbe Casserole, mit einem Plus statt dem Knopf und einem Rand in der Farbe der Leiste */
export const AddPot = () => (
  <svg className="pot-art add-pot" data-red="" viewBox="-6 6 132 108" aria-hidden="true">
    <g className="add-pot-edge">
      <path d={HANDLES} />
      <circle cx="60" cy="60" r="48" />
    </g>
    <Drawing plus />
  </svg>
);

/** Die bunte Reihe von der Anmeldeseite, auch im Impressum. Im Startbild (index.html) steht sie nochmals als Zeichnung. */
export const PotRow = () => (
  <div className="pot-row" aria-hidden="true">
    {["hauptgang", "dessert", "salat", "apero", "suppe", "getraenk"].map((c) => <Pot key={c} categories={[c]} />)}
  </div>
);
