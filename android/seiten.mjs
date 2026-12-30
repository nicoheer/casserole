// Holt echte Rezeptseiten wie die Import-Funktion und liest sie mit demselben Code aus
import { draftFromHtml } from "../supabase/functions/import-recipe/parse.ts";
const headers = { "User-Agent": "Mozilla/5.0 (compatible; Casserole/1.0; persoenliche Rezeptsammlung)", Accept: "text/html,application/xhtml+xml", "Accept-Language": "de-CH,de;q=0.9,en;q=0.5" };
const get = async (u) => { const r = await fetch(u, { headers, signal: AbortSignal.timeout(25000) }); return { status: r.status, url: r.url, html: await r.text() }; };
const lists = [
  ["https://fooby.ch/de/rezepte.html", /href="([^"]*\/rezepte\/\d+\/[^"?#]+|[^"]*rezept-detail[^"?#]*)"/g],
  ["https://www.swissmilk.ch/de/rezepte-kochideen/", /href="([^"]*\/rezepte-kochideen\/rezepte\/[^"?#]+)"/g],
  ["https://www.bettybossi.ch/de/Rezept/", /href="([^"]*\/Rezept\/ShowRezept\/[^"#]+)"/g],
  ["https://migusto.migros.ch/de/rezepte.html", /href="([^"]*\/de\/rezepte\/[a-z][^"?#]+)"/g],
];
const urls = ["https://fooby.ch/en/recipes/rezept-detail.id-24923.html", "https://www.lecker.de/zuercher-geschnetzeltes"];
for (const [l, rx] of lists) {
  try { const p = await get(l); const hits = [...new Set([...p.html.matchAll(rx)].map((m) => new URL(m[1].replaceAll("&amp;", "&"), p.url).href))]; console.log("LISTE", l, p.status, hits.length); urls.push(...hits.slice(0, 2)); } catch (e) { console.log("LISTE", l, String(e)); }
}
for (const u of urls) {
  try { const p = await get(u); const d = draftFromHtml(p.html, p.url); console.log("SEITE", p.status, u.slice(0, 110), d ? `${d.ingredients.length} Zutaten, ${d.steps.length} Schritte, Bild ${!!d.imageUrl}, ${d.servings} ${d.servingsUnit}, ${d.totalMinutes} Min.` : `keine Rezeptdaten, dann liest Gemini den Text (${p.html.length} Zeichen)`); } catch (e) { console.log("SEITE", u, String(e)); }
}
