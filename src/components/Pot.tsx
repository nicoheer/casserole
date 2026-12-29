import type { CSSProperties } from "react";
import { categoryColor } from "../lib/categories.ts";

/** Eine Casserole von oben, mit Deckel. Die Farbe des Emails steht für die Kategorie. */
export const Pot = ({ categories = [], className = "" }: { categories?: string[]; className?: string }) => (
  <span className={`pot ${className}`} style={{ "--pot": categoryColor(categories) } as CSSProperties} aria-hidden="true">
    <svg viewBox="0 0 120 100">
      <path className="pot-handle" d="M18 35C-1 30-1 70 18 65M102 35c19-5 19 35 0 30" />
      <circle className="pot-body" cx="60" cy="50" r="48" />
      <circle className="pot-lid" cx="60" cy="50" r="43.500" />
      <circle className="pot-lid-ring" cx="60" cy="50" r="31" />
      <circle className="pot-knob" cx="60" cy="50" r="9.500" />
      <path className="pot-shine" d="M31 38a31 31 0 0 1 17-16.500" />
    </svg>
  </span>
);
