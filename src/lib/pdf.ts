import { jsPDF } from "jspdf";
import textBold from "../assets/pdf/text-700.ttf?url";
import textRegular from "../assets/pdf/text-400.ttf?url";
import titleBold from "../assets/pdf/titel-700.ttf?url";
import { categoryLabel } from "./categories.ts";
import { cookbookPlan, type Part, type PartId } from "./cookbook.ts";
import { minutesText } from "./format.ts";
import { toBase64 } from "./images.ts";
import { amountText } from "./ingredients.ts";
import { seasonInfo, seasonsText } from "./seasons.ts";
import type { Recipe } from "./types.ts";

// Kochbuch als PDF, A4 hoch. Gemessen wird in Punkt.
const W = 595.28, H = 841.89;
const LEFT = 51, RIGHT = 51, TOP = 54, BOTTOM = H - 62;
const WIDE = W - LEFT - RIGHT;
const SIDE = 178, GAP = 26, MAIN = WIDE - SIDE - GAP;
const AMOUNT = 58;
const INK = "#2a1916", MUTED = "#6d5c59", LINE = "#e5dcda", RED = "#b3141d", BUTTER = "#f0b008";
/** Foto quer über die Seite */
export const PHOTO_RATIO = 493 / 250;
const PHOTO_H = WIDE / PHOTO_RATIO;

const darker = (hex: string) => `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.77).toString(16).padStart(2, "0")).join("")}`;

type Face = "text" | "bold" | "title";

async function openDocument(title: string) {
  const doc = new jsPDF({ unit: "pt", format: "a4", compress: true, putOnlyUsedFonts: true });
  await Promise.all(([["text", textRegular], ["bold", textBold], ["title", titleBold]] as const).map(async ([name, url]) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error("font_missing");
    doc.addFileToVFS(`${name}.ttf`, await toBase64(await res.blob()));
    doc.addFont(`${name}.ttf`, name, "normal");
  }));
  doc.setProperties({ title, creator: "Casserole" });
  doc.setLanguage("de-CH");
  return doc;
}

const FRACTIONS: Record<string, string> = { "⅓": "1/3", "⅔": "2/3", "⅛": "1/8", "⅜": "3/8", "⅝": "5/8", "⅞": "7/8", "⅕": "1/5", "⅖": "2/5", "⅗": "3/5", "⅘": "4/5", "⅙": "1/6" };

/** Kann die Schrift ein Zeichen nicht (Emojis, seltene Brüche), wird es ersetzt oder weggelassen */
function makeClean(doc: jsPDF) {
  doc.setFont("text", "normal");
  const meta = (doc.getFont() as unknown as { metadata: { characterToGlyph: (code: number) => number } }).metadata;
  const known = new Map<number, boolean>();
  const has = (code: number) => {
    if (!known.has(code)) known.set(code, meta.characterToGlyph(code) > 0);
    return known.get(code)!;
  };
  return (text: string) =>
    [...text.normalize("NFC")
      .replace(/(\d)?([⅓⅔⅛⅜⅝⅞⅕⅖⅗⅘⅙])/g, (_, n: string | undefined, f: string) => (n ? `${n} ` : "") + FRACTIONS[f])
      .replace(/℃/g, "°C").replace(/→/g, "–").replace(/[′]/g, "'").replace(/[\u00a0\u2000-\u200a\u202f\t]/g, " ")]
      .filter((c) => c === "\n" || (c.codePointAt(0)! <= 0xffff && has(c.codePointAt(0)!)))
      .join("").replace(/ {2,}/g, " ").trim();
}

export async function cookbookPdf({ title, recipes, color = RED, photo, onProgress }: {
  title: string;
  /** Farbe der Casserole auf der Titelseite */
  color?: string;
  recipes: Recipe[];
  photo: ((r: Recipe) => Promise<Uint8Array | null>) | null;
  onProgress: (done: number) => void;
}): Promise<{ blob: Blob; pages: number }> {
  const doc = await openDocument(title);
  const clean = makeClean(doc);
  const { body, contents } = cookbookPlan(recipes);
  const font = (face: Face, size: number, color = INK) => {
    doc.setFont(face, "normal");
    doc.setFontSize(size);
    doc.setTextColor(color);
  };
  const wrap = (text: string, width: number): string[] =>
    text.split("\n").flatMap((l) => (l.trim() ? doc.splitTextToSize(l.trim(), width) as string[] : []));
  const bookTitle = clean(title) || "Kochbuch";

  // ---------------------------------------------------------------- Titelseite
  const cover = () => {
    const x = W / 2, y = H - 175, r = 318;
    doc.setDrawColor(color);
    doc.setLineWidth(52);
    doc.ellipse(x - r + 6, y, 66, 118, "S");
    doc.ellipse(x + r - 6, y, 66, 118, "S");
    doc.setFillColor(color);
    doc.circle(x, y, r, "F");
    doc.setDrawColor(darker(color));
    doc.setLineWidth(20);
    doc.circle(x, y, r * 0.79, "S");
    doc.setFillColor(color === "#e39a0b" ? "#ffffff" : BUTTER); // Gold auf Gelb sähe man nicht
    doc.circle(x, y, r * 0.229, "F");
    // Glanzlicht wie im Logo: ein Achtelkreis links oben
    const a = r * 0.583, k = 0.2652 * a, p = (deg: number, d = 0) => {
      const w = (deg * Math.PI) / 180;
      return [x + a * Math.cos(w) - d * Math.sin(w), y + a * Math.sin(w) + d * Math.cos(w)];
    };
    const from = p(203), c1 = p(203, k * 0.85), c2 = p(247, -k * 0.85), to = p(247);
    doc.setDrawColor("#ffffff");
    doc.setLineCap("round");
    doc.setLineWidth(38);
    doc.lines([[c1[0] - from[0], c1[1] - from[1], c2[0] - from[0], c2[1] - from[1], to[0] - from[0], to[1] - from[1]]], from[0], from[1]);
    doc.setLineCap("butt");

    let size = 60;
    font("title", size);
    let lines = wrap(bookTitle, WIDE);
    while (size > 30 && (lines.length > 2 || lines.some((l) => doc.getTextWidth(l) > WIDE))) {
      font("title", size -= 4);
      lines = wrap(bookTitle, WIDE);
    }
    lines = lines.slice(0, 3);
    lines.forEach((l, i) => doc.text(l, LEFT, 118 + i * size * 1.04));
    font("text", 15, MUTED);
    doc.text(
      `${recipes.length} ${recipes.length === 1 ? "Rezept" : "Rezepte"}, geordnet nach Jahreszeit und Gang`,
      LEFT, 118 + (lines.length - 1) * size * 1.04 + 30);
  };

  // ---------------------------------------------------------------- Inhaltsverzeichnis
  // Einmal zum Zählen der Seiten, am Schluss noch einmal mit den Seitenzahlen
  const COL = (WIDE - 32) / 2, FIRST = TOP + 78;
  const layContents = (at: ((page: number) => void) | null, pageOf: Map<string, number>): number => {
    let page = 0, col = 0, y = FIRST;
    const x = () => LEFT + col * (COL + 32);
    const need = (h: number) => {
      if (y + h <= BOTTOM) return;
      y = page === 0 ? FIRST : TOP + 14;
      if (++col > 1) {
        col = 0;
        page++;
        y = TOP + 14;
      }
      at?.(page);
    };
    at?.(0);
    if (at) {
      font("title", 34);
      doc.text("Inhalt", LEFT, TOP + 26);
    }
    for (const part of contents) {
      font("text", 11);
      const firstLines = wrap(clean(part.courses[0].recipes[0].title), COL - 34).length;
      need(26 + 19 + firstLines * 14.5);
      const top = y <= FIRST && page === 0 || y <= TOP + 14;
      if (!top) y += 12;
      if (at) {
        doc.setFillColor(part.color);
        doc.rect(x(), y - 10.5, 12, 12, "F");
        font("title", 17);
        doc.text(part.label, x() + 20, y);
      }
      y += 22;
      for (const course of part.courses) {
        font("text", 11);
        need(18 + wrap(clean(course.recipes[0].title), COL - 34).length * 14.5);
        if (at) {
          font("bold", 11, MUTED);
          doc.text(course.label, x(), y);
        }
        y += 16;
        for (const r of course.recipes) {
          font("text", 11);
          const lines = wrap(clean(r.title), COL - 34);
          need(lines.length * 14.5);
          if (at) {
            const n = pageOf.get(r.id)!;
            font("text", 11);
            lines.forEach((l, i) => doc.text(l, x(), y + i * 14.5));
            font("bold", 11);
            doc.text(String(n), x() + COL, y + (lines.length - 1) * 14.5, { align: "right" });
            doc.link(x(), y - 11, COL, lines.length * 14.5 + 2, { pageNumber: n });
          }
          y += lines.length * 14.5 + 2.5;
        }
        y += 7;
      }
    }
    return page + 1;
  };

  cover();
  const contentPages = layContents(null, new Map());
  for (let i = 0; i < contentPages; i++) doc.addPage();

  // ---------------------------------------------------------------- Rezepte
  const order: PartId[] = ["fruehling", "sommer", "herbst", "winter", "immer"];
  /** Register am Rand: jede Jahreszeit auf ihrer eigenen Höhe */
  const newPage = (part: Part) => {
    doc.addPage();
    const h = 92, y = TOP + order.indexOf(part.id) * (h + 6);
    doc.setFillColor(part.color);
    doc.rect(W - 22, y, 22, h, "F");
    font("bold", 10, part.id === "herbst" || part.id === "winter" || part.id === "immer" ? "#ffffff" : INK);
    doc.text(part.label, W - 14.2, y + h / 2 - doc.getTextWidth(part.label) / 2, { angle: -90 });
  };

  const pageOf = new Map<string, number>();
  let count = 0;
  for (const part of body) {
    for (const course of part.courses) {
      for (const r of course.recipes) {
        const picture = photo && r.image_path ? await photo(r) : null;
        newPage(part);
        const start = doc.getNumberOfPages();
        pageOf.set(r.id, start);
        let y = TOP;
        if (picture) {
          doc.addImage(picture, "JPEG", LEFT, y, WIDE, PHOTO_H, undefined, "NONE");
          y += PHOTO_H + 38;
        } else y += 24;

        font("title", 27);
        for (const l of wrap(clean(r.title), WIDE)) {
          doc.text(l, LEFT, y);
          y += 29;
        }
        const servings = r.servings ? `${Number(r.servings.toFixed(2))} ${r.servings_unit ?? "Portionen"}` : "";
        const seasons = seasonInfo(r).seasons;
        const facts = [r.categories.map(categoryLabel).join(", "), servings, r.total_minutes !== null ? minutesText(r.total_minutes) : "",
          `Saison: ${seasonsText(seasons)}`].filter(Boolean).map(clean);
        font("bold", 11, MUTED);
        y -= 6;
        let fx = LEFT;
        for (const f of facts) {
          const w = doc.getTextWidth(f);
          if (fx > LEFT && fx + w > LEFT + WIDE) {
            fx = LEFT;
            y += 15.5;
          }
          doc.text(f, fx, y);
          fx += w + 20;
        }
        y += 22;
        if (r.description) {
          font("text", 11);
          for (const l of wrap(clean(r.description), WIDE).slice(0, 8)) {
            doc.text(l, LEFT, y);
            y += 15.5;
          }
          y += 5;
        }
        doc.setDrawColor(LINE);
        doc.setLineWidth(0.8);
        doc.line(LEFT, y - 4, LEFT + WIDE, y - 4);
        y += 22;

        // Zutaten und Zubereitung laufen nebeneinander, jede Spalte bei Bedarf über mehrere Seiten
        const flow = () => {
          let page = start, at = y;
          doc.setPage(page);
          return {
            get y() { return at; },
            /** Platz für h Punkt, sonst weiter auf der nächsten Seite */
            room(h: number) {
              if (at + h > BOTTOM) {
                if (page === doc.getNumberOfPages()) newPage(part);
                page++;
                at = TOP + 12;
              }
              doc.setPage(page);
            },
            skip(h: number) { at += h; },
          };
        };

        const side = flow();
        if (r.ingredients.length) {
          side.room(30);
          font("title", 15);
          doc.text("Zutaten", LEFT, side.y);
          side.skip(21);
        }
        r.ingredients.forEach((i, n) => {
          if ("group" in i) {
            font("bold", 11);
            const lines = wrap(clean(i.group), SIDE);
            side.skip(n ? 6 : 2);
            side.room(lines.length * 14.5 + 16);
            font("bold", 11);
            lines.forEach((l) => {
              doc.text(l, LEFT, side.y);
              side.skip(14.5);
            });
            side.skip(2);
            return;
          }
          font("bold", 11);
          const amount = wrap(clean(amountText(i)), AMOUNT);
          font("text", 11);
          const name = wrap(clean(i.name), SIDE - AMOUNT - 9);
          const rows = Math.max(amount.length, name.length, 1);
          side.room(rows * 14);
          font("bold", 11);
          amount.forEach((l, k) => doc.text(l, LEFT + AMOUNT, side.y + k * 14, { align: "right" }));
          font("text", 11);
          name.forEach((l, k) => doc.text(l, LEFT + AMOUNT + 9, side.y + k * 14));
          side.skip(rows * 14 + 4.5);
        });

        const main = flow();
        const X = LEFT + SIDE + GAP;
        const paragraph = (text: string, x: number, width: number, before?: () => void) => {
          font("text", 11);
          const lines = wrap(clean(text), width);
          // Kurze Absätze bleiben zusammen, lange dürfen nach zwei Zeilen umbrechen
          main.room(Math.min(lines.length, lines.length <= 7 ? 7 : 2) * 15.5 - 6);
          before?.();
          for (const l of lines) {
            main.room(4);
            font("text", 11);
            doc.text(l, x, main.y);
            main.skip(15.5);
          }
        };
        if (r.steps.length) {
          main.room(30);
          font("title", 15);
          doc.text("Zubereitung", X, main.y);
          main.skip(21);
        }
        let n = 0;
        for (const step of r.steps) {
          if (/:$/.test(step) && step.length < 80) {
            main.skip(5);
            main.room(46);
            font("bold", 11);
            doc.text(clean(step.slice(0, -1)), X, main.y);
            main.skip(17);
            continue;
          }
          const number = String(++n);
          paragraph(step, X + 24, MAIN - 24, () => {
            font("title", 15, RED);
            doc.text(number, X, main.y + 0.5);
          });
          main.skip(6);
        }
        if (r.notes) {
          main.skip(10);
          main.room(50);
          font("title", 15);
          doc.text("Tipps", X, main.y);
          main.skip(20);
          for (const t of r.notes.split(/\n+/).filter((s) => s.trim())) {
            paragraph(t, X, MAIN);
            main.skip(3);
          }
        }
        const source = clean(r.source_name ?? (r.source_url ? new URL(r.source_url).hostname.replace(/^www\./, "") : ""));
        if (source) {
          main.skip(8);
          main.room(4);
          font("text", 10, MUTED);
          const line = (wrap(`Quelle: ${source}`, MAIN)[0]);
          if (r.source_url) doc.textWithLink(line, X, main.y, { url: r.source_url });
          else doc.text(line, X, main.y);
        }
        doc.setPage(doc.getNumberOfPages());
        onProgress(++count);
        await new Promise((ok) => setTimeout(ok));
      }
    }
  }

  layContents((page) => doc.setPage(2 + page), pageOf);

  // ---------------------------------------------------------------- Fusszeile und Lesezeichen
  const pages = doc.getNumberOfPages();
  font("text", 10);
  let foot = bookTitle;
  while (doc.getTextWidth(foot) > WIDE - 40) foot = `${foot.slice(0, -2).trimEnd()}…`;
  for (let p = 2; p <= pages; p++) {
    doc.setPage(p);
    font("text", 10, MUTED);
    doc.text(foot, LEFT, H - 34);
    font("bold", 10, INK);
    doc.text(String(p), LEFT + WIDE, H - 34, { align: "right" });
    if (p > 1 + contentPages) doc.link(LEFT, H - 46, WIDE, 18, { pageNumber: 2 });
  }
  doc.outline.add(null, "Inhalt", { pageNumber: 2 });
  for (const part of body) {
    const node = doc.outline.add(null, part.label, { pageNumber: pageOf.get(part.courses[0].recipes[0].id)! });
    for (const c of part.courses) for (const r of c.recipes) doc.outline.add(node, r.title, { pageNumber: pageOf.get(r.id)! });
  }
  return { blob: doc.output("blob"), pages };
}
