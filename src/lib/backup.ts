import { amountText } from "./ingredients.ts";
import { downloadImage } from "./images.ts";
import type { Cookbook, CookbookRecipe, Entry, Rating, Recipe } from "./types.ts";
import { unzip, zip, type ZipFile } from "./zip.ts";

export type Backup = {
  app: "casserole"; version: 1; created: string;
  recipes: (Recipe & { from?: string })[]; entries: (Entry & { by: string; mine: boolean })[]; ratings: Rating[];
  cookbooks: Pick<Cookbook, "id" | "name">[]; cookbookRecipes: CookbookRecipe[];
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const lines = (s: string) => esc(s).replaceAll("\n", "<br>");

/** Lesbar ohne App: eine einzige Seite, die jeder Browser öffnet */
export function readable(b: Backup): string {
  const recipe = (r: Backup["recipes"][number]) => `<article><h2>${esc(r.title)}</h2>${r.image_path ? `<img src="bilder/${esc(r.image_path)}" alt="" loading="lazy">` : ""}
<p>${[r.from && `Von ${esc(r.from)}`, r.servings && `Für ${r.servings} ${esc(r.servings_unit ?? "Portionen")}`, r.total_minutes && `${r.total_minutes} Minuten`].filter(Boolean).join(". ")}</p>
${r.description ? `<p>${lines(r.description)}</p>` : ""}<ul>${r.ingredients.map((i) => ("group" in i ? `</ul><h3>${esc(i.group)}</h3><ul>` : `<li>${esc(`${amountText(i, 1)} ${i.name}`.trim())}</li>`)).join("")}</ul>
<ol>${r.steps.map((s) => `<li>${lines(s)}</li>`).join("")}</ol>${r.notes ? `<p><b>Tipps:</b> ${lines(r.notes)}</p>` : ""}${r.source_url || r.source_name ? `<p>Quelle: ${esc(r.source_name ?? "")} ${esc(r.source_url ?? "")}</p>` : ""}
${b.entries.filter((e) => e.recipe_id === r.id).map((e) => `<blockquote>${e.body ? lines(e.body) : ""}${e.photos.map((p) => `<img src="bilder/${esc(p)}" alt="" loading="lazy">`).join("")}<br>${esc(e.by)}</blockquote>`).join("")}</article>`;
  return `<!doctype html><html lang="de-CH"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Casserole, Sicherung</title>
<style>body{font:1rem/1.5 system-ui;max-width:44rem;margin:2rem auto;padding:0 1rem}article{border-top:1px solid #ccc;padding:1rem 0}img{max-width:100%;max-height:22rem}</style>
<h1>Casserole, Sicherung vom ${new Date(b.created).toLocaleDateString("de-CH")}</h1>${[...b.recipes].sort((x, y) => x.title.localeCompare(y.title, "de")).map(recipe).join("\n")}</html>`;
}

/** Packt alles in eine ZIP-Datei. missing: Bilder, die sich nicht laden liessen. */
export async function makeBackup(b: Backup, onStep: (done: number, all: number) => void): Promise<{ file: Blob; missing: number }> {
  const paths = [...new Set([...b.recipes.flatMap((r) => r.image_path ?? []), ...b.entries.flatMap((e) => e.photos)])];
  const images: ZipFile[] = [];
  let done = 0;
  const queue = [...paths];
  onStep(0, paths.length);
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let p = queue.shift(); p; p = queue.shift()) {
      const blob = await downloadImage(p);
      if (blob) images.push({ name: `bilder/${p}`, data: new Uint8Array(await blob.arrayBuffer()) });
      onStep(++done, paths.length);
    }
  }));
  const text = (name: string, s: string) => ({ name, data: new TextEncoder().encode(s) });
  return {
    file: zip([text("Rezepte lesen.html", readable(b)), text("rezepte.json", JSON.stringify(b, null, 1)), ...images]),
    missing: paths.length - images.length,
  };
}

export async function openBackup(file: Blob): Promise<{ backup: Backup; image: (path: string) => Blob | null }> {
  const files = unzip(await file.arrayBuffer());
  const json = files.get("rezepte.json");
  if (!json) throw new Error("bad_backup");
  const backup = JSON.parse(new TextDecoder().decode(json)) as Backup;
  if (backup.app !== "casserole" || !Array.isArray(backup.recipes)) throw new Error("bad_backup");
  return { backup, image: (p) => {
    const d = files.get(`bilder/${p}`);
    return d ? new Blob([d as BlobPart], { type: "image/jpeg" }) : null;
  } };
}
