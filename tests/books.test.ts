import assert from "node:assert/strict";
import { test } from "node:test";
import { BOOK_COLORS, bookColors } from "../src/lib/bookColors.ts";

test("Jedes Kochbuch hat eine eigene Farbe, und neue ändern alte nicht", () => {
  // Alle Nummern führen zur selben Farbe, sie müssen also ausweichen
  const books = Array.from({ length: BOOK_COLORS.length }, (_, i) => ({ id: `0000000c-0000-4000-8000-${String(i).padStart(12, "0")}`, created_at: `2026-01-${String(i + 1).padStart(2, "0")}` }));
  const all = bookColors(books);
  assert.equal(new Set(all.values()).size, BOOK_COLORS.length);
  const few = bookColors(books.slice(0, 5));
  for (const [id, color] of few) assert.equal(all.get(id), color);
  assert.equal(bookColors([...books, { id: "ffffffff-0000-4000-8000-000000000000", created_at: "2027" }]).size, BOOK_COLORS.length + 1);
});
