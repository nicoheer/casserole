import { useDeferredValue, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { IconCart, IconSearch } from "../components/Icons.tsx";
import { turnShakeOn } from "../components/Planning.tsx";
import { type Pick, RecipeGrid } from "../components/RecipeGrid.tsx";
import { Empty } from "../components/ui.tsx";
import { CATEGORIES } from "../lib/categories.ts";
import { matches, queryWords } from "../lib/format.ts";
import { seasonInfo, SEASONS, seasonLabel, type Season } from "../lib/seasons.ts";
import { switchShake, useShakeInvite } from "../lib/shake.ts";
import { useShopping } from "../lib/shoppingList.ts";
import { useRatings, useStore } from "../lib/store.tsx";
import type { Recipe } from "../lib/types.ts";

const text = (r: Recipe) =>
  [r.title, r.description, r.source_name, ...r.ingredients.map((i) => ("group" in i ? i.group : i.name))].join(" ");

/** Steht das Gesuchte nicht im Titel, sagt die Karte, welche Zutat gemeint ist */
function foundIn(r: Recipe, query: string): string | undefined {
  const words = queryWords(query).filter((w) => !matches(r.title, w));
  const names = r.ingredients.flatMap((i) => ("group" in i ? [] : [i.name.replace(/,.*/, "")])).filter((n) => words.some((w) => matches(n, w)));
  return names.length ? `Mit ${[...new Set(names)].slice(0, 2).join(", ")}` : undefined;
}

/** Mit ?wahl=1 in der Adresse wählt man Rezepte für die Einkaufsliste an */
export const usePicking = () => useSearchParams()[0].has("wahl");

/** Führt zur Einkaufsliste. Ist sie noch leer, zuerst zur Auswahl der Rezepte. */
export function ShoppingButton() {
  const { me } = useStore();
  const { empty } = useShopping(me);
  return (
    <Link className="btn" to={empty ? { search: "?wahl=1" } : "/einkauf"}><IconCart size={18} /> Einkaufsliste</Link>
  );
}

function PickBar({ picked }: { picked: ReadonlySet<string> }) {
  const { me } = useStore();
  const { setRecipes } = useShopping(me);
  const navigate = useNavigate();
  return (
    <div className="pick-bar" role="region" aria-label="Auswahl">
      <span className="pick-count" aria-live="polite">{picked.size ? `${picked.size} gewählt` : "Rezepte antippen"}</span>
      <button className="btn" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate({ search: "" }, { replace: true }))}>Abbrechen</button>
      <button className="btn primary" disabled={!picked.size} onClick={() => {
        setRecipes(picked);
        navigate("/einkauf", { replace: true });
      }}>Zur Liste</button>
    </div>
  );
}

/** Suche, Kategorien und Sortierung. Der Zustand steht in der Adresse, damit "Zurück" ihn behält. */
export function RecipeBrowser({ recipes, empty }: { recipes: Recipe[]; empty: React.ReactNode }) {
  const [params, setParams] = useSearchParams();
  const ratings = useRatings();
  const q = params.get("q") ?? "";
  const cat = params.get("k") ?? "";
  const sort = params.get("s") ?? "neu";
  const season = (SEASONS.find((s) => s.id === params.get("z"))?.id ?? "") as Season | "";
  const query = useDeferredValue(q);
  const picking = usePicking();
  const { me, recipes: everything } = useStore();
  const { recipes: onList } = useShopping(me);
  // Beginnt mit dem, was schon auf der Liste steht. Nach dem Abbrechen wieder von vorn.
  const [draft, setDraft] = useState<ReadonlySet<string> | null>(null);
  if (!picking && draft) setDraft(null);
  const picked = draft ?? new Set(everything.filter((r) => onList[r.id]).map((r) => r.id));
  const pick: Pick | undefined = picking ? {
    ids: picked,
    toggle: (id) => {
      const next = new Set(picked);
      if (!next.delete(id)) next.add(id);
      setDraft(next);
    },
  } : undefined;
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

  const note = query ? (r: Recipe) => foundIn(r, query) : undefined;

  if (!recipes.length) return <>{empty}</>;
  return (
    <>
      <div className="tools">
        <label className="search">
          <IconSearch size={20} />
          <input type="search" value={q} onChange={(e) => set("q", e.target.value)} placeholder="Rezept oder Zutat" aria-label="Rezept oder Zutat suchen" />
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
            {s.label}
          </button>
        ))}
      </div>
      {inSeason.length > 0 && <RecipeGrid recipes={inSeason} pick={pick} note={note} />}
      {always.length > 0 && (
        <section className="always">
          {!inSeason.length && <p className="muted">Nichts Typisches für {seasonLabel(season as Season)}.</p>}
          <h2>Immer</h2>
          <RecipeGrid recipes={always} pick={pick} note={note} />
        </section>
      )}
      {!inSeason.length && !always.length && (
        <Empty title="Nichts gefunden">
          <button className="btn" onClick={() => setParams(picking ? { wahl: "1" } : {}, { replace: true })}>Suche zurücksetzen</button>
        </Empty>
      )}
      {picking && <PickBar picked={picked} />}
    </>
  );
}

export function Library() {
  const { recipes } = useStore();
  const picking = usePicking();
  const invite = useShakeInvite();
  return (
    <main className="page">
      {picking ? <h1 className="pick-title">Was kochst du?</h1> : <h1 className="visually-hidden">Alle Rezepte</h1>}
      {invite && !picking && recipes.some((r) => r.categories.includes("hauptgang")) && (
        <p className="note shake-hint">
          <span>Keine Idee? Schüttle dein Handy, und Casserole lost einen Hauptgang aus.</span>
          <button className="text-btn" onClick={turnShakeOn}>Einschalten</button>
          <button className="text-btn" onClick={() => switchShake(false)}>Nein danke</button>
        </p>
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
