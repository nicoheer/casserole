import { ApkUpdate, oldApk } from "../components/AndroidApp.tsx";
import { guest } from "../lib/guest.ts";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { IconCart, IconClose, IconSearch } from "../components/Icons.tsx";
import { turnShakeOn } from "../components/Planning.tsx";
import { type Pick, RecipeGrid } from "../components/RecipeGrid.tsx";
import { StarInput } from "../components/Stars.tsx";
import { Empty } from "../components/ui.tsx";
import { categoryLabel, COURSES } from "../lib/categories.ts";
import { matches, queryWords, starsText } from "../lib/format.ts";
import { seasonInfo, SEASONS, seasonLabel, type Season } from "../lib/seasons.ts";
import { switchShake, useShakeInvite } from "../lib/shake.ts";
import { useShopping } from "../lib/shoppingList.ts";
import { useRatings, useStore } from "../lib/store.tsx";
import type { Recipe } from "../lib/types.ts";
import { isVegan, isVegetarian } from "../lib/vegetarian.ts";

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

/** Mindestens so viele Sterne, in halben Schritten von 1 bis 10. Es zählt der Durchschnitt, der auch auf der Karte steht. */
function StarFilter({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  const [preview, setPreview] = useState<number | null>(null);
  const now = preview ?? value;
  const from = (v: number) => (v === 10 ? "5" : `ab ${starsText(v)}`);
  return (
    <div className="star-filter" data-on={value ? "" : undefined}>
      <StarInput value={value} onChange={onChange} onPreview={setPreview} label="Mindestens so viele Sterne"
        describe={(v) => (v ? `${from(v)} Sterne` : "Alle Rezepte")} />
      <span className="star-value">
        {now ? <b>{from(now)}</b> : <span className="muted">Bewertung</span>}
        {value && <button type="button" onClick={() => onChange(null)} aria-label="Sternefilter aufheben"><IconClose size={16} /></button>}
      </span>
    </div>
  );
}

/** Schnelle Rezepte, in Minuten Gesamtzeit */
const QUICK = 30;

/** Suche, Kategorien und Sortierung. Der Zustand steht in der Adresse, damit "Zurück" ihn behält. */
export function RecipeBrowser({ recipes, empty }: { recipes: Recipe[]; empty: React.ReactNode }) {
  const [params, setParams] = useSearchParams();
  const ratings = useRatings();
  const q = params.get("q") ?? "";
  const cat = params.get("k") ?? "";
  const sort = params.get("s") ?? "neu";
  const season = (SEASONS.find((s) => s.id === params.get("z"))?.id ?? "") as Season | "";
  const quick = params.has("t");
  // 1: vegetarisch, 2: vegan
  const diet = params.get("v");
  const stars = Math.min(10, Math.max(0, Math.trunc(Number(params.get("r"))) || 0)) || null;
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
  // Die Adresse folgt mit kleiner Verzögerung. Wer schnell zwei Filter antippt, soll keinen davon verlieren.
  const latest = useRef(params);
  useEffect(() => {
    latest.current = params;
  }, [params]);
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(latest.current);
    if (value) next.set(key, value);
    else next.delete(key);
    latest.current = next;
    setParams(next, { replace: true });
  };

  const shown = useMemo(() => {
    const rated = (r: Recipe) => ratings.get(r.id)?.average ?? 0;
    const list = recipes.filter((r) => (!cat || r.categories.includes(cat)) && (!query || matches(text(r), query))
      && (!diet || (diet === "2" ? isVegan(r) : isVegetarian(r))) && (!quick || (r.total_minutes !== null && r.total_minutes <= QUICK)) && (!stars || rated(r) >= stars));
    list.sort(
      sort === "az" ? (a, b) => a.title.localeCompare(b.title, "de-CH")
        : sort === "beste" ? (a, b) => rated(b) - rated(a) || a.title.localeCompare(b.title, "de-CH")
        : sort === "schnell" ? (a, b) => (a.total_minutes ?? 1e9) - (b.total_minutes ?? 1e9)
        : (a, b) => b.created_at.localeCompare(a.created_at),
    );
    // Beim Ändern der Einkaufsliste steht zuoberst, was schon darauf ist. Beim An- und Abwählen springt nichts.
    return picking ? [...list.filter((r) => onList[r.id]), ...list.filter((r) => !onList[r.id])] : list;
  }, [recipes, cat, query, sort, ratings, quick, stars, diet, picking, onList]);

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
      <div className="filters">
        <div role="group" aria-label="Kategorie">
          <button className="chip" aria-pressed={!cat} onClick={() => set("k", "")}>Alle</button>
          {COURSES.map((c) => (
            <button key={c.id} className="chip" aria-pressed={cat === c.id} style={{ "--c": c.color } as React.CSSProperties}
              onClick={() => set("k", cat === c.id ? "" : c.id)}>
              {c.label}
            </button>
          ))}
          <button className="chip chip-veg" aria-pressed={diet === "1"} onClick={() => set("v", diet === "1" ? "" : "1")}>Vegetarisch</button>
          <button className="chip chip-veg" aria-pressed={diet === "2"} onClick={() => set("v", diet === "2" ? "" : "2")}>Vegan</button>
        </div>
        <div role="group" aria-label="Jahreszeit">
          {SEASONS.map((s) => (
            <button key={s.id} className="chip" aria-pressed={season === s.id} style={{ "--c": s.color } as React.CSSProperties}
              onClick={() => set("z", season === s.id ? "" : s.id)}>
              {s.label}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Zeit und Bewertung">
          <button className="chip" aria-pressed={quick} onClick={() => set("t", quick ? "" : "1")}>Bis {QUICK} Min.</button>
          <StarFilter value={stars} onChange={(v) => set("r", v ? String(v) : "")} />
        </div>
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
        <Empty title={cat && !recipes.some((r) => r.categories.includes(cat)) ? `Noch kein Rezept unter ${categoryLabel(cat)}` : "Nichts gefunden"}>
          <button className="btn" onClick={() => setParams(picking ? { wahl: "1" } : {}, { replace: true })}>Alle Rezepte zeigen</button>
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
  // Die Auswahl beginnt oben, dort steht, was schon auf der Einkaufsliste ist
  useEffect(() => {
    if (picking) window.scrollTo(0, 0);
  }, [picking]);
  return (
    <main className="page">
      {picking ? <h1 className="pick-title">Was kochst du?</h1> : <h1 className="visually-hidden">Alle Rezepte</h1>}
      {invite && !picking && recipes.some((r) => r.categories.includes("hauptgang")) && (
        <p className="note shake-hint">
          <span>Was kochen wir heute? Einmal schütteln für einen Vorschlag.</span>
          <button className="text-btn" onClick={turnShakeOn}>Einschalten</button>
          <button className="text-btn" onClick={() => switchShake(false)}>Nein danke</button>
        </p>
      )}
      {oldApk && !picking && (
        <div className="note app-hint">
          <p><b>Neue Android-App:</b> Nach dem Speichern kommst du damit zurück in die App, aus der du geteilt hast. Laden, öffnen und auf «Aktualisieren» tippen.</p>
          <ApkUpdate />
        </div>
      )}
      <RecipeBrowser recipes={recipes} empty={
        <Empty title="Noch ist kein Topf auf dem Herd">
          <p>{guest ? "Schreibe dein erstes Rezept auf. Es bleibt auf diesem Gerät." : "Hole dir ein Rezept von einer Webseite, fotografiere eine Seite aus deinem Kochbuch oder schreibe eines auf."}</p>
          <Link className="btn primary" to="/neu">Erstes Rezept erfassen</Link>
        </Empty>
      } />
    </main>
  );
}
