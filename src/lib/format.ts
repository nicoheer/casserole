export function minutesText(min: number): string {
  if (min < 60) return `${min} Min.`;
  if (min >= 2880) return `${Math.round(min / 1440)} Tage`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} Std. ${m} Min.` : `${h} Std.`;
}

/** "45", "1:30", "1 Std. 30 Min.", "1h30", "90 min" -> Minuten */
export function parseMinutes(s: string): number | null {
  const t = s.trim().toLowerCase().replace(",", ".");
  if (!t) return null;
  let m = t.match(/^(\d+):(\d{1,2})$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = t.match(/^(\d+(?:\.\d+)?)\s*(?:h|std\.?|stunden?)\s*(?:(\d+)\s*(?:m|min\.?|minuten)?)?$/);
  if (m) return Math.round(Number(m[1]) * 60) + Number(m[2] ?? 0);
  m = t.match(/^(\d+)\s*(?:m|min\.?|minuten)?$/);
  if (m) return Number(m[1]);
  m = t.match(/^(\d+)\s*tage?$/);
  return m ? Number(m[1]) * 1440 : null;
}

export function agoText(iso: string, now = Date.now()): string {
  const days = Math.floor((now - Date.parse(iso)) / 86400000);
  if (days < 1) return "heute";
  if (days === 1) return "gestern";
  if (days < 14) return `vor ${days} Tagen`;
  if (days < 60) return `vor ${Math.round(days / 7)} Wochen`;
  if (days < 365) return `vor ${Math.round(days / 30.4)} Monaten`;
  const y = Math.floor(days / 365);
  return y === 1 ? "vor einem Jahr" : `vor ${y} Jahren`;
}

export const dateText = (iso: string) =>
  new Date(iso).toLocaleDateString("de-CH", {
    day: "numeric", month: "long",
    ...(new Date(iso).getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }),
  });

/** 9 -> "4.5" */
export const starsText = (value: number) => (Math.round(value) / 2).toFixed(1).replace(".0", "");

/** Für die Suche: Älplermagronen findet man auch mit "aelpler" oder "alpler" */
export const fold = (s: string) =>
  s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
/** Alle Wörter müssen vorkommen. Kurze nur am Anfang oder Ende eines Worts, sonst steckt "Reis" in "Preiselbeeren". */
export function matches(haystack: string, query: string): boolean {
  const forms = [fold, plain].map((f) => ({ f, text: f(haystack), words: f(haystack).split(/[^a-z0-9]+/) }));
  return queryWords(query).every((w) => forms.some(({ f, text, words }) => {
    const x = f(w);
    if (x === "ei" || x === "eier") return words.some((y) => /^ei(er|gelb|weiss|klar)?$/.test(y));
    if (x.length <= 4) return words.some((y) => y.startsWith(x) || y.endsWith(x)) || (/[^a-z0-9]/.test(x) && text.includes(x));
    // Einzahl und Mehrzahl: "Tomaten" findet auch "Tomate"
    return text.includes(x) || text.includes(x.replace(/(?<=.{4})(en|e|n|s)$/, ""));
  }));
}
export const queryWords = (query: string) => query.split(/[\s,;+]+/).filter((w) => w && !/^(und|mit)$/i.test(w));
