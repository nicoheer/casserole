/** Eine Casserole von oben, mit Deckel und Messingknopf. */
export const Logo = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="-4 -4 128 128" aria-hidden="true">
    <path d="M18 44C-2 38-2 82 18 76M102 44c20-6 20 38 0 32" fill="none" stroke="#b3141d" strokeWidth="8" strokeLinecap="round" />
    <circle cx="60" cy="60" r="48" fill="#b3141d" />
    <circle cx="60" cy="60" r="38" fill="none" stroke="#8c0d15" strokeWidth="3" />
    <path d="M34.500 49a28 28 0 0 1 14.500-14.500" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
    <circle cx="60" cy="60" r="11" fill="#f0b008" />
  </svg>
);
