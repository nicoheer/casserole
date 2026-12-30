// Tage als "2026-12-30", in der Zeitzone des Geräts. Gerechnet wird mittags,
// damit die Zeitumstellung keinen Tag verschiebt.
const WEEKDAYS = ["Sonntag", "Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag"];

const parse = (day: string) => new Date(`${day}T12:00:00`);
export const isoDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function addDays(day: string, n: number): string {
  const d = parse(day);
  d.setDate(d.getDate() + n);
  return isoDay(d);
}
export const mondayOf = (day: string) => addDays(day, -((parse(day).getDay() + 6) % 7));
export const daysFrom = (day: string, count = 7) => Array.from({ length: count }, (_, i) => addDays(day, i));
export const isDay = (s: string | null): s is string => !!s && /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(parse(s).getTime());

export const weekday = (day: string) => WEEKDAYS[parse(day).getDay()];
export const dayNumber = (day: string) => parse(day).getDate();
const monthDay = (day: string) => parse(day).toLocaleDateString("de-CH", { day: "numeric", month: "long" });
/** "Donnerstag, 31. Dezember" */
export const dayText = (day: string) => `${weekday(day)}, ${monthDay(day)}`;
/** "Heute", "Morgen" oder der volle Tag */
export const nearText = (day: string, today = isoDay()) =>
  day === today ? "Heute" : day === addDays(today, 1) ? "Morgen" : dayText(day);

export function weekText(monday: string): string {
  const sunday = addDays(monday, 6);
  const sameMonth = monday.slice(0, 7) === sunday.slice(0, 7);
  return `${sameMonth ? `${dayNumber(monday)}.` : monthDay(monday)} bis ${monthDay(sunday)}`;
}
/** "Januar" oder über den Monatswechsel "Dezember / Januar" */
export function monthText(monday: string): string {
  const name = (day: string) => parse(day).toLocaleDateString("de-CH", { month: "long" });
  const [a, b] = [name(monday), name(addDays(monday, 6))];
  return a === b ? a : `${a} / ${b}`;
}
export function weekName(monday: string, today = isoDay()): string {
  const current = mondayOf(today);
  return monday === current ? "Diese Woche" : monday === addDays(current, 7) ? "Nächste Woche"
    : monday === addDays(current, -7) ? "Letzte Woche" : `Woche vom ${monthDay(monday)}`;
}

/** Erster freier Tag der Woche, nie in der Vergangenheit */
export const freeDay = (monday: string, taken: (day: string) => boolean, today = isoDay()) =>
  daysFrom(monday).find((d) => d >= today && !taken(d)) ?? null;
