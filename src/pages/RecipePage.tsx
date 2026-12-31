import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useViewTransitionState } from "react-router";
import { IconBack, IconBook, IconCart, IconEdit, IconMinus, IconPlus, IconShare, IconSun, IconTrash, IconWeek } from "../components/Icons.tsx";
import { VersionsSheet } from "../components/Versions.tsx";
import { Entries } from "../components/Entries.tsx";
import { DaySheet } from "../components/Planning.tsx";
import { RecipeImage } from "../components/RecipeImage.tsx";
import { ShareSheet } from "../components/ShareSheet.tsx";
import { StarInput } from "../components/Stars.tsx";
import { Empty, ErrorNote, Sheet, toast, useAction } from "../components/ui.tsx";
import { androidApp } from "../lib/androidApp.ts";
import { categoryColor, categoryLabel } from "../lib/categories.ts";
import { agoText, minutesText, starsText } from "../lib/format.ts";
import { amountText } from "../lib/ingredients.ts";
import { seasonInfo, seasonsText } from "../lib/seasons.ts";
import { isVegan, isVegetarian } from "../lib/vegetarian.ts";
import { useShopping } from "../lib/shoppingList.ts";
import { useCanEdit, useOpenBooks, useRatings, useStore } from "../lib/store.tsx";
import type { Recipe } from "../lib/types.ts";

/** Hält den Bildschirm wach, solange der Schalter an ist */
function useWakeLock() {
  const [on, setOn] = useState(false);
  const supported = !!androidApp || "wakeLock" in navigator;
  useEffect(() => {
    if (!on || !supported) return;
    if (androidApp) {
      androidApp.awake(true);
      return () => androidApp!.awake(false);
    }
    let lock: WakeLockSentinel | null = null;
    let gone = false;
    const get = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        lock = await navigator.wakeLock.request("screen");
        if (gone) void lock.release();
      } catch {
        setOn(false);
        toast("Der Bildschirm lässt sich gerade nicht wach halten");
      }
    };
    void get();
    document.addEventListener("visibilitychange", get);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", get);
      void lock?.release();
    };
  }, [on, supported]);
  return { on, setOn, supported };
}

export function BackButton({ to = "/" }: { to?: string }) {
  const navigate = useNavigate();
  return (
    <button className="icon-btn" aria-label="Zurück" title="Zurück"
      onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(to, { replace: true }))}>
      <IconBack />
    </button>
  );
}

export function RecipePage() {
  const { id } = useParams();
  const { recipes, ready } = useStore();
  const recipe = recipes.find((r) => r.id === id);
  if (!recipe) {
    return ready ? (
      <main className="page">
        <Empty title="Dieses Rezept ist nicht mehr da">
          <p>Es wurde gelöscht oder nicht mehr mit dir geteilt.</p>
          <Link className="btn" to="/">Zu allen Rezepten</Link>
        </Empty>
      </main>
    ) : <main className="page" aria-busy="true" />;
  }
  return <RecipeView key={recipe.id} recipe={recipe} />;
}

function RecipeView({ recipe: r }: { recipe: Recipe }) {
  const store = useStore();
  const { me, people, cookbooks, cookbookRecipes, recipeShares, markOpened, rate } = store;
  const rating = useRatings().get(r.id);
  const [servings, setServings] = useState(r.servings);
  const [done, setDone] = useState<ReadonlySet<number>>(new Set());
  const [sheet, setSheet] = useState<"share" | "books" | "delete" | "plan" | "versions" | null>(null);
  const wake = useWakeLock();
  const shopping = useShopping(me);
  const moving = useViewTransitionState(`/rezept/${r.id}`);
  const mine = r.owner_id === me;
  const canEdit = useCanEdit()(r);
  const season = seasonInfo(r);
  const factor = r.servings && servings ? servings / r.servings : 1;

  useEffect(() => void markOpened(r.id), [r.id, markOpened]);
  useEffect(() => setServings(r.servings), [r.servings]);
  useEffect(() => {
    document.title = `${r.title} – Casserole`;
    return () => {
      document.title = "Casserole";
    };
  }, [r.title]);

  const step = !servings ? 1 : servings >= 20 ? Math.max(1, Math.round((r.servings ?? 10) / 4)) : 1;
  const inBooks = cookbooks.filter((c) => cookbookRecipes.some((x) => x.cookbook_id === c.id && x.recipe_id === r.id));
  const others = store.ratings.filter((x) => x.recipe_id === r.id && x.user_id !== me);
  const sharedWith = recipeShares.filter((s) => s.recipe_id === r.id && s.user_id !== me).length;

  // Zwischentitel zählen nicht als Schritt
  const steps = useMemo(() => {
    let n = 0;
    return r.steps.map((text) => (/:$/.test(text) && text.length < 80 ? { title: text.slice(0, -1) } : { n: ++n, text }));
  }, [r.steps]);

  const doRate = async (v: number | null) => {
    try {
      await rate(r.id, v);
    } catch {
      toast("Bewertung nicht gespeichert. Versuche es nochmals.");
    }
  };

  const source = r.source_url
    ? <a href={r.source_url} target="_blank" rel="noopener noreferrer">Original bei {r.source_name ?? new URL(r.source_url).hostname}</a>
    : r.source_name ? <span>Aus {r.source_name}</span> : null;
  const versions = canEdit && Date.parse(r.updated_at) - Date.parse(r.created_at) > 5000
    && <button className="text-btn" onClick={() => setSheet("versions")}>Frühere Fassungen</button>;

  return (
    <main className="recipe" style={{ "--c": categoryColor(r.categories) } as React.CSSProperties}>
      <div className="bar">
        <BackButton />
        <span className="spacer" />
        {mine && <button className="icon-btn" onClick={() => setSheet("books")} aria-label="In Kochbuch legen"><IconBook /></button>}
        {mine && <button className="icon-btn" onClick={() => setSheet("share")} aria-label="Teilen"><IconShare /></button>}
        {canEdit && <Link className="icon-btn" to={`/rezept/${r.id}/bearbeiten`} aria-label="Bearbeiten" title="Bearbeiten"><IconEdit /></Link>}
        {mine && <button className="icon-btn" onClick={() => setSheet("delete")} aria-label="Löschen"><IconTrash /></button>}
      </div>

      <div className="recipe-photo">
        <RecipeImage large categories={r.categories} path={r.image_path} style={moving ? { viewTransitionName: "photo" } : undefined} />
      </div>

      <header className="recipe-head">
        <h1>{r.title}</h1>
        <p className="facts">
          {r.categories.length > 0 && <strong>{r.categories.map(categoryLabel).join(", ")}</strong>}
          {r.total_minutes !== null && <span>{minutesText(r.total_minutes)}</span>}
          {isVegetarian(r) && <span>{isVegan(r) ? "Vegan" : "Vegetarisch"}</span>}
          {r.prep_minutes !== null && r.prep_minutes !== r.total_minutes && <span>davon {minutesText(r.prep_minutes)} Arbeit</span>}
        </p>
        <p className="season">
          Saison: <b>{seasonsText(season.seasons)}</b>
          {season.because.length > 0 && <span className="muted"> wegen {season.because.slice(0, 4).join(", ")}</span>}
        </p>
        <div className="rating">
          <StarInput value={rating?.mine ?? null} onChange={doRate} />
          <span className="rating-text">{rating?.mine ? <><b>{rating.mine}</b>/10</> : "Bewerten"}</span>
        </div>
        {others.length > 0 && (
          <p className="small muted">
            {others.map((o) => `${people[o.user_id] ?? "Jemand"} ${starsText(o.value)}`).join(", ")}
            {rating?.mine ? `, Schnitt ${(rating.average! / 2).toFixed(1)} Sterne` : ""}
          </p>
        )}
        {r.description && <p className="description">{r.description}</p>}
        <p className="small muted origin">
          {(source || versions) && <span className="origin-row">{source}{versions}</span>}
          {!mine && <span>Geteilt von {people[r.owner_id] ?? "jemandem"}</span>}
          {inBooks.length > 0 && (
            <span>In {inBooks.map((b, i) => <span key={b.id}>{i > 0 && ", "}<Link to={`/kochbuch/${b.id}`}>{b.name}</Link></span>)}</span>
          )}
          {mine && sharedWith > 0 && <span>Einzeln geteilt mit {sharedWith} {sharedWith === 1 ? "Person" : "Personen"}</span>}
          {r.updated_by && r.updated_by !== me && <span>Zuletzt geändert von {people[r.updated_by] ?? "jemandem"}, {agoText(r.updated_at)}</span>}
        </p>
      </header>

      <section className="ingredients" aria-label="Zutaten">
        <div className="section-head">
          <h2>Zutaten</h2>
          {servings && (
            <div className="servings">
              <button className="round-btn" aria-label="Weniger" disabled={servings <= step} onClick={() => setServings(Math.max(1, Math.ceil(servings - step)))}><IconMinus size={18} /></button>
              <span aria-live="polite"><b>{Number(servings.toFixed(2))}</b> {r.servings_unit ?? "Portionen"}</span>
              <button className="round-btn" aria-label="Mehr" onClick={() => setServings(Math.floor(servings + step))}><IconPlus size={18} /></button>
            </div>
          )}
        </div>
        {r.ingredients.length ? (
          <ul className="ing">
            {r.ingredients.map((i, n) => "group" in i
              ? <li key={n} className="ing-group">{i.group}</li>
              : <li key={n}><span className="ing-amount">{amountText(i, factor)}</span><span>{i.name}</span></li>)}
          </ul>
        ) : <p className="muted">Keine Zutaten erfasst.</p>}
        {factor !== 1 && <p className="small muted">Umgerechnet von {r.servings} {r.servings_unit ?? "Portionen"}. Zeiten im Text bleiben gleich.</p>}
        <div className="to-shop">
        {r.ingredients.length > 0 && (shopping.recipes[r.id]
          ? <Link className="btn small-btn" to="/einkauf"><IconCart size={18} /> Zur Einkaufsliste</Link>
          : (
            <button className="btn small-btn" onClick={() => {
              shopping.setFactor(r.id, factor);
              toast("Zutaten sind auf der Einkaufsliste");
            }}><IconCart size={18} /> Auf die Einkaufsliste</button>
          ))}
          <button className="btn small-btn" onClick={() => setSheet("plan")}><IconWeek size={18} /> Einplanen</button>
        </div>
      </section>

      <section className="method" aria-label="Zubereitung">
        <div className="section-head">
          <h2>Zubereitung</h2>
          {wake.supported && r.steps.length > 0 && (
            <button className="btn small-btn" aria-pressed={wake.on} onClick={() => wake.setOn(!wake.on)}>
              <IconSun size={18} /> {wake.on ? "Bildschirm bleibt an" : "Bildschirm anlassen"}
            </button>
          )}
        </div>
        {steps.length ? (
          <ol className="steps">
            {steps.map((s, i) => "title" in s ? <li key={i} className="step-title">{s.title}</li> : (
              <li key={i}>
                <button className="step" aria-pressed={done.has(i)} onClick={() => setDone((d) => {
                  const next = new Set(d);
                  if (!next.delete(i)) next.add(i);
                  return next;
                })}>
                  <span className="step-n">{s.n}</span>
                  <span>{s.text}</span>
                </button>
              </li>
            ))}
          </ol>
        ) : <p className="muted">Keine Schritte erfasst.</p>}
        {r.notes && <div className="notes"><h2>Tipps</h2><p>{r.notes}</p></div>}
        <Entries recipeId={r.id} />
      </section>

      {sheet === "versions" && <VersionsSheet recipe={r} onClose={() => setSheet(null)} />}
      {sheet === "plan" && <DaySheet recipe={r} onClose={() => setSheet(null)} />}
      {sheet === "share" && <ShareSheet target={{ kind: "recipe", id: r.id, name: r.title }} onClose={() => setSheet(null)} />}
      {sheet === "books" && <BooksSheet recipe={r} onClose={() => setSheet(null)} />}
      {sheet === "delete" && <DeleteSheet recipe={r} onClose={() => setSheet(null)} />}
    </main>
  );
}

function BooksSheet({ recipe, onClose }: { recipe: Recipe; onClose: () => void }) {
  const { cookbookRecipes, setInCookbook } = useStore();
  const cookbooks = useOpenBooks();
  const { error, run } = useAction();
  return (
    <Sheet title="In Kochbuch legen" onClose={onClose}>
      {cookbooks.length ? (
        <ul className="rows">
          {cookbooks.map((c) => {
            const on = cookbookRecipes.some((x) => x.cookbook_id === c.id && x.recipe_id === recipe.id);
            return (
              <li key={c.id}>
                <label className="check">
                  <input type="checkbox" checked={on} onChange={() => run(() => setInCookbook(c.id, recipe.id, !on))} />
                  <span>{c.name}</span>
                </label>
              </li>
            );
          })}
        </ul>
      ) : (
        <>
          <p className="muted">Du hast noch kein Kochbuch. In einem Kochbuch sammelst du Rezepte und teilst sie mit anderen.</p>
          <Link className="btn primary wide" to="/kochbuecher">Kochbuch anlegen</Link>
        </>
      )}
      <ErrorNote>{error}</ErrorNote>
    </Sheet>
  );
}

function DeleteSheet({ recipe, onClose }: { recipe: Recipe; onClose: () => void }) {
  const { deleteRecipe } = useStore();
  const navigate = useNavigate();
  const { busy, error, run } = useAction();
  return (
    <Sheet title="Rezept löschen?" onClose={onClose}>
      <p>«{recipe.title}» wird endgültig gelöscht, auch bei allen, mit denen du es teilst.</p>
      <ErrorNote>{error}</ErrorNote>
      <button className="btn danger wide" disabled={busy} onClick={() => run(async () => {
        await deleteRecipe(recipe);
        navigate("/", { replace: true });
        toast("Rezept gelöscht");
      })}>Endgültig löschen</button>
    </Sheet>
  );
}
