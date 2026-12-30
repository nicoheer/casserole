/** Email-Farben, die sich auch nebeneinander klar unterscheiden */
export const BOOK_COLORS = [
  "#b3141d", "#1b8587", "#e39a0b", "#6c417f", "#2c7d52", "#c93a70", "#3a5fa0", "#de6426", "#6d7f92", "#6f9a35", "#8a5a33", "#26324a",
];

/**
 * Jedes Kochbuch bekommt seine Farbe aus der eigenen Nummer, alle sehen also dieselbe. Ist sie schon vergeben,
 * weicht das jüngere Buch auf die nächste freie aus. Ein neues Buch ändert darum nie die Farbe eines alten.
 */
export function bookColors(books: { id: string; created_at: string }[]): Map<string, string> {
  const colors = new Map<string, string>();
  const used = new Set<number>();
  for (const b of [...books].sort((x, y) => x.created_at.localeCompare(y.created_at) || x.id.localeCompare(y.id))) {
    if (used.size === BOOK_COLORS.length) used.clear(); // mehr Bücher als Farben: von vorn
    let i = parseInt(b.id.slice(0, 8), 16) % BOOK_COLORS.length || 0;
    while (used.has(i)) i = (i + 1) % BOOK_COLORS.length;
    used.add(i);
    colors.set(b.id, BOOK_COLORS[i]);
  }
  return colors;
}
