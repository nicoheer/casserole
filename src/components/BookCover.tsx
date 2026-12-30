import type { CSSProperties } from "react";

/** Ein Kochbuch in seiner Farbe, vorn darauf immer die weisse Casserole */
export const BookCover = ({ color }: { color: string }) => (
  <span className="cover" style={{ "--book": color } as CSSProperties} aria-hidden="true">
    <svg viewBox="-4 6 128 108">
      <path d="M18 44C-2 38-2 82 18 76M102 44c20-6 20 38 0 32" />
      <circle cx="60" cy="60" r="45" />
      <circle cx="60" cy="60" r="31" className="cover-ring" />
      <circle cx="60" cy="60" r="10" className="cover-knob" />
    </svg>
  </span>
);
