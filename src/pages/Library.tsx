import { useDeferredValue, useMemo } from "react";
import { Link, useSearchParams } from "react-router";
import { IconAgain, IconSearch } from "../components/Icons.tsx";
import { RecipeGrid } from "../components/RecipeGrid.tsx";
import { Empty } from "../components/ui.tsx";
import { CATEGORIES } from "../lib/categories.ts";
import { matches } from "../lib/format.ts";
import { currentSeason, seasonInfo, SEASONS, seasonLabel, type Season } from "../lib/seasons.ts";
import { useRatings, useStore } from "../lib/store.tsx";
import type { Recipe } from "../lib/types.ts";

const text = (r: Recipe) =>
  [r.title, r.description, r.source_name, ...r.ingredients.map((i) => ("group" in i ? i.group : i.name))].join(" ");

/** Suche, Kategorien und Sortierung. Der Zustand steht in der Adresse, damit "Zurück" ihn behält. */
export function RecipeBrowser({ recipes, empty }: { recipes: Recipe[]; empty: React.ReactNode }) {
  const [params, setParams] = useSearchParams();
  const ratings = useRatings();
  const q = params.get("q") ?? "";
  const cat = params.get("k") ?? "";
  const sort = params.get("s") ?? "neu";
  const season = (SEASONS.find((s) => s.id === params.get("z"))?.id ?? "") as Season | "";
  const query = useDeferredValue(q);
  const set = (key: string, value: string) =>
    setParams((p) => {
      if (value) p.set(key, value);
      else p.delete(key);
      return p;
    }, { replace: true });

  const used = useMemo(() => {
    const ids = new Set(recipes.flatMap((r) => r.categories));
    return CATEGORIES.filter((c) => ids.has(c.id));
  }, [recipes]);

  const shown = useMemo(() => {
    const list = recipes.filter((r) => (!cat || r.categories.includes(cat)) && (!query || matches(text(r), query)));
    const rated = (r: Recipe) => ratings.get(r.id)?.average ?? 0;
    return list.sort(
      sort === "az" ? (a, b) => a.title.localeCompare(b.title, "de-CH")
        : sort === "beste" ? (a, b) => rated(b) - rated(a) || a.title.localeCompare(b.title, "de-CH")
        : sort === "schnell" ? (a, b) => (a.total_minutes ?? 1e9) - (b.total_minutes ?? 1e9)
        : (a, b) => b.created_at.localeCompare(a.created_at),
    );
  }, [recipes, cat, query, sort, ratings]);

  // Mit gewählter Jahreszeit: zuerst, was genau dann Saison hat, danach, was immer passt
  const inSeason = season ? shown.filter((r) => seasonInfo(r).seasons.includes(season)) : shown;
  const always = season ? shown.filter((r) => !seasonInfo(r).seasons.length) : [];

  if (!recipes.length) return <>{empty}</>;
  return (
    <>
      <div className="tools">
        <label className="search">
          <IconSearch size={20} />
          <input type="search" value={q} onChange={(e) => set("q", e.target.value)} placeholder="Suchen" aria-label="Rezept oder Zutat suchen" />
        </label>
        <select className="sort" value={sort} onChange={(e) => set("s", e.target.value === "neu" ? "" : e.target.value)} aria-label="Sortierung">
          <option value="neu">Neueste</option>
          <option value="beste">Beste</option>
          <option value="schnell">Schnellste</option>
          <option value="az">A bis Z</option>
        </select>
      </div>
      {used.length > 1 && (
        <div className="chips" role="group" aria-label="Kategorie">
          <button className="chip" aria-pressed={!cat} onClick={() => set("k", "")}>Alle</button>
          {used.map((c) => (
            <button key={c.id} className="chip" aria-pressed={cat === c.id} style={{ "--c": c.color } as React.CSSProperties}
              onClick={() => set("k", cat === c.id ? "" : c.id)}>
              {c.label}
            </button>
          ))}
        </div>
      )}
      <div className="chips seasons" role="group" aria-label="Jahreszeit">
        {SEASONS.map((s) => (
          <button key={s.id} className="chip" aria-pressed={season === s.id} style={{ "--c": s.color } as React.CSSProperties}
            onClick={() => set("z", season === s.id ? "" : s.id)}>
            {s.label}{s.id === currentSeason() && <span className="chip-now"> jetzt</span>}
          </button>
        ))}
      </div>
      {inSeason.length > 0 && <RecipeGrid recipes={inSeason} />}
      {always.length > 0 && (
        <section className="always">
          <h2>{inSeason.length ? "Passt das ganze Jahr" : `Nichts Typisches für ${seasonLabel(season as Season)}, aber das passt das ganze Jahr`}</h2>
          <RecipeGrid recipes={always} />
        </section>
      )}
      {!inSeason.length && !always.length && (
        <Empty title="Nichts gefunden">
          <button className="btn" onClick={() => setParams({}, { replace: true })}>Suche zurücksetzen</button>
        </Empty>
      )}
    </>
  );
}

export function Library() {
  const { recipes } = useStore();
  return (
    <main className="page">
      <h1 className="visually-hidden">Alle Rezepte</h1>
      {recipes.length > 0 && (
        <Link to="/vorschlaege" className="again-link">
          <IconAgain size={22} />
          <span>Zeig mir 10 Rezepte, die ich lange nicht geöffnet habe</span>
        </Link>
      )}
      <RecipeBrowser recipes={recipes} empty={
        <Empty title="Noch ist kein Topf auf dem Herd">
          <p>Hol dir ein Rezept von einer Webseite, fotografier eine Seite aus deinem Kochbuch oder schreib eines auf.</p>
          <Link className="btn primary" to="/neu">Erstes Rezept erfassen</Link>
        </Empty>
      } />
    </main>
  );
}
