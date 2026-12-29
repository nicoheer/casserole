import type { Ingredient } from "./types.ts";

const FRACTIONS: Record<string, number> = {
  "½": 1 / 2, "¼": 1 / 4, "¾": 3 / 4, "⅓": 1 / 3, "⅔": 2 / 3, "⅕": 1 / 5, "⅖": 2 / 5, "⅗": 3 / 5, "⅘": 4 / 5,
  "⅙": 1 / 6, "⅛": 1 / 8, "⅜": 3 / 8, "⅝": 5 / 8, "⅞": 7 / 8,
};
const FRAC = "[½¼¾⅓⅔⅕⅖⅗⅘⅙⅛⅜⅝⅞]";
const NUM = `(?:\\d+\\s*${FRAC}|${FRAC}|\\d+\\s+\\d+\\s*/\\s*\\d+|\\d+\\s*/\\s*\\d+|\\d{1,3}(?:['’]\\d{3})+|\\d+(?:[.,]\\d+)?)`;

const UNITS = [
  "g", "gr", "gramm", "kg", "mg", "ml", "cl", "dl", "l", "liter", "litre", "litres", "el", "tl", "kl", "esslöffel", "teelöffel",
  "kaffeelöffel", "msp", "messerspitze", "messerspitzen", "prise", "prisen", "bund", "bunde", "bünde", "zweig", "zweige", "zweiglein",
  "blatt", "blätter", "scheibe", "scheiben", "tranche", "tranchen", "stück", "stk", "st", "dose", "dosen", "pck", "pkg", "pack",
  "packung", "packungen", "päckchen", "würfel", "tasse", "tassen", "glas", "gläser", "becher", "zehe", "zehen", "handvoll",
  "schuss", "spritzer", "tropfen", "beutel", "stange", "stangen", "cm", "cup", "cups", "tbsp", "tsp", "oz", "lb", "bunch", "sprig",
  "sprigs", "sachet", "sachets", "pinch",
];
const UNIT = `(?:${[...UNITS].sort((a, b) => b.length - a.length).join("|")})`;

const LINE = new RegExp(
  `^(?:(ca\\.?|circa|etwa)\\s+)?(${NUM})(?:\\s*(?:-|–|bis)\\s*(${NUM}))?\\s*(?:(${UNIT})(?:\\.(?=\\s)|(?=\\s)))?\\s*(\\S.*)$`,
  "iu",
);

export function parseNumber(s: string): number | null {
  const t = s.trim().replace(/['’]/g, "");
  let m = t.match(new RegExp(`^(\\d+)?\\s*(${FRAC})$`, "u"));
  if (m) return Number(m[1] ?? 0) + FRACTIONS[m[2]];
  m = t.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
  if (m) return Number(m[3]) ? Number(m[1] ?? 0) + Number(m[2]) / Number(m[3]) : null;
  const n = Number(t.replace(",", "."));
  return t !== "" && Number.isFinite(n) ? n : null;
}

export function parseIngredient(line: string): Ingredient | null {
  const text = line.replace(/\s+/g, " ").replace(/^[-•*–]\s+/, "").trim();
  if (!text) return null;
  if (/:$/.test(text)) return { group: text.replace(/\s*:$/, "") };
  const m = text.match(LINE);
  if (!m) return { amount: null, unit: null, name: text };
  const amount = parseNumber(m[2]);
  // "1/2-cm-Würfel" oder "00-Mehl" sind keine Mengen
  if (amount === null || amount === 0 || /^[-–/]/.test(m[5])) return { amount: null, unit: null, name: text };
  const amountMax = m[3] ? parseNumber(m[3]) : null;
  return {
    amount,
    ...(amountMax && amountMax > amount ? { amountMax } : {}),
    unit: m[4] ?? null,
    name: m[1] ? `${m[5]} (ca.)` : m[5],
  };
}

export const parseIngredients = (text: string): Ingredient[] =>
  text.split("\n").map(parseIngredient).filter((i): i is Ingredient => i !== null);

const METRIC = /^(g|gr|gramm|mg|ml|cl|cm)$/i;
const DECIMAL = /^(kg|dl|l|liter|litres?)$/i;
const NICE: [number, string][] = [[1 / 8, "⅛"], [1 / 4, "¼"], [1 / 3, "⅓"], [3 / 8, "⅜"], [1 / 2, "½"], [5 / 8, "⅝"], [2 / 3, "⅔"], [3 / 4, "¾"], [7 / 8, "⅞"]];

const trim = (n: number, digits: number) => String(Number(n.toFixed(digits)));

/** Zahl so schreiben, wie man sie in der Küche abmisst */
export function formatAmount(n: number, unit: string | null): string {
  if (unit && METRIC.test(unit)) return trim(n, n < 10 ? 1 : 0);
  if (unit && DECIMAL.test(unit)) return trim(n, 2);
  const whole = Math.floor(n + 1e-6);
  const rest = n - whole;
  if (rest < 0.03) return String(whole || trim(n, 2));
  if (rest > 0.97) return String(whole + 1);
  const nice = NICE.find(([v]) => Math.abs(v - rest) < 0.03);
  if (nice) return (whole || "") + nice[1];
  return trim(n, n < 10 ? 2 : 1);
}

export function amountText(i: Exclude<Ingredient, { group: string }>, factor = 1): string {
  if (i.amount === null) return "";
  const low = formatAmount(i.amount * factor, i.unit);
  const high = i.amountMax ? formatAmount(i.amountMax * factor, i.unit) : null;
  return [high && high !== low ? `${low}–${high}` : low, i.unit].filter(Boolean).join(" ");
}

/** Zurück in Text zum Bearbeiten. parseIngredients(ingredientsToText(x)) ergibt wieder x. */
export function ingredientsToText(list: Ingredient[]): string {
  return list.map((i) => {
    if ("group" in i) return `${i.group}:`;
    if (i.amount === null) return i.name;
    const exact = (n: number) => {
      const pretty = formatAmount(n, i.unit);
      return Math.abs((parseNumber(pretty) ?? 0) - n) < 0.004 ? pretty : trim(n, 3);
    };
    const amount = i.amountMax ? `${exact(i.amount)}–${exact(i.amountMax)}` : exact(i.amount);
    return [amount, i.unit, i.name].filter(Boolean).join(" ");
  }).join("\n");
}
