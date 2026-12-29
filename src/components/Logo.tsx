/** Eine Casserole von oben. Die Rille im Deckel ist das C. */
export const Logo = ({ size }: { size: number }) => (
  <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true">
    <g transform="translate(0 10)">
      <path d="M18 34C-2 28-2 72 18 66M102 34c20-6 20 38 0 32" fill="none" stroke="#b3141d" strokeWidth="8" strokeLinecap="round" />
      <circle cx="60" cy="50" r="48" fill="#b3141d" />
      <path d="M78.400 31.600a26 26 0 1 0 0 36.800" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
      <circle cx="60" cy="50" r="9.500" fill="#f0b008" />
    </g>
  </svg>
);
