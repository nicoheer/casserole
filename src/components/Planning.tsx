import { useMemo, useState } from "react";
import { Link } from "react-router";
import { categoryLabel } from "../lib/categories.ts";
import { courseOf } from "../lib/cookbook.ts";
import { matches, minutesText } from "../lib/format.ts";
import { canShake, switchShake, useShakeSetting } from "../lib/shake.ts";
import { useStore } from "../lib/store.tsx";
import type { Recipe } from "../lib/types.ts";
import { daysFrom, isoDay, nearText, weekday } from "../lib/week.ts";
import { useWeekPlan } from "../lib/weekPlan.ts";
import { IconSearch } from "./Icons.tsx";
import { RecipeImage } from "./RecipeImage.tsx";
import { Sheet, toast } from "./ui.tsx";

/**
 * Der Plan mit echten Rezepten. Pro Tag sind mehrere Menüs möglich. Im gemeinsamen Plan kann eines dabei sein, das
 * man nicht sieht: Jemand hat ein Rezept einer dritten Person eingeplant. Auch dann gilt der Tag als belegt.
 */
export function usePlan() {
  const { me, recipes } = useStore();
  const plan = useWeekPlan(me);
  const byId = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);
  return {
    ...plan,
    /** Die Menüs eines Tages mit ihrer Rezeptnummer. Ohne Rezept: nicht mit dir geteilt. */
    menus: (day: string): { id: string; recipe?: Recipe }[] => (plan.days[day] ?? []).map((id) => ({ id, recipe: byId.get(id) })),
    taken: (day: string) => !!plan.days[day]?.length,
    others: plan.members.filter((m) => m.id !== me),
  };
}

export const NOT_SHARED = "Nicht mit dir geteiltes Rezept";

/** Kurze Angaben unter dem Titel */
export function Facts({ recipe: r }: { recipe: Recipe }) {
  const course = courseOf(r);
  return (
    <span className="grid-meta">
      {course && <span>{categoryLabel(course)}</span>}
      {r.total_minutes !== null && <span>{minutesText(r.total_minutes)}</span>}
    </span>
  );
}

/** Wann kochst du dieses Rezept? Die nächsten zwei Wochen zur Auswahl. */
export function DaySheet({ recipe, onClose }: { recipe: Recipe; onClose: () => void }) {
  const { menus, add, remove } = usePlan();
  return (
    <Sheet title="Wann kochst du es?" onClose={onClose}>
      <ul className="day-list">
        {daysFrom(isoDay(), 14).map((day) => {
          const planned = menus(day);
          const already = planned.some((m) => m.id === recipe.id);
          return (
            <li key={day}>
              <button type="button" aria-pressed={already} onClick={() => {
                if (already) remove(day, recipe.id);
                else add(day, recipe.id);
                toast(already ? `«${recipe.title}» ist am ${weekday(day)} nicht mehr geplant` : `«${recipe.title}» ist für ${weekday(day)} eingeplant`);
                onClose();
              }}>
                <b>{nearText(day)}</b>
                <span className="small muted">{planned.map((m) => m.recipe?.title ?? NOT_SHARED).join(", ") || "frei"}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}

/** Rezept für einen Tag wählen, mit den Hauptgängen zuoberst */
export function RecipeSearch({ onPick }: { onPick: (r: Recipe) => void }) {
  const { recipes } = useStore();
  const [q, setQ] = useState("");
  const found = useMemo(() => {
    const list = recipes.filter((r) => !q || matches([r.title, ...r.ingredients.map((i) => ("group" in i ? "" : i.name))].join(" "), q))
      .sort((a, b) => a.title.localeCompare(b.title, "de-CH"));
    const main = (r: Recipe) => r.categories.includes("hauptgang");
    return [{ label: "Hauptgang", list: list.filter(main) }, { label: "Alles andere", list: list.filter((r) => !main(r)) }].filter((g) => g.list.length);
  }, [recipes, q]);
  return (
    <>
      <label className="search">
        <IconSearch size={20} />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rezept oder Zutat" aria-label="Rezept oder Zutat suchen" />
      </label>
      {found.map((g) => (
        <section key={g.label}>
          <h3>{g.label}</h3>
          <ul className="pick-list">
            {g.list.map((r) => (
              <li key={r.id}>
                <button type="button" onClick={() => onPick(r)}>
                  <RecipeImage categories={r.categories} path={r.image_path} />
                  <span><span className="grid-title">{r.title}</span><Facts recipe={r} /></span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!found.length && <p className="muted">Kein Rezept gefunden.</p>}
    </>
  );
}

// Was schon kam, kommt erst wieder, wenn alle dran waren
const drawn = new Set<string>();
export function drawMain(recipes: Recipe[], not?: string): string | null {
  const mains = recipes.filter((r) => r.categories.includes("hauptgang"));
  let pool = mains.filter((r) => !drawn.has(r.id) && r.id !== not);
  if (!pool.length) {
    drawn.clear();
    pool = mains.length > 1 ? mains.filter((r) => r.id !== not) : mains;
  }
  const r = pool[Math.floor(Math.random() * pool.length)];
  if (r) drawn.add(r.id);
  return r?.id ?? null;
}

export async function turnShakeOn() {
  toast(await switchShake(true) ? "Schüttle dein Handy für ein zufälliges Rezept" : "Dein Handy hat den Zugriff abgelehnt. Schliesse Casserole ganz, öffne es neu und versuche es nochmals.");
}

/** Zufälliger Hauptgang, nach dem Schütteln */
export function RandomSheet({ id, onAgain, onClose }: { id: string | null; onAgain: () => void; onClose: () => void }) {
  const { recipes } = useStore();
  const [planning, setPlanning] = useState(false);
  const shakes = useShakeSetting();
  const recipe = recipes.find((r) => r.id === id);
  if (recipe && planning) return <DaySheet recipe={recipe} onClose={onClose} />;
  return (
    <Sheet title={recipe ? "Wie wäre es damit?" : "Noch kein Hauptgang"} onClose={onClose}>
      {recipe ? (
        <>
          <Link key={recipe.id} to={`/rezept/${recipe.id}`} className="random" onClick={onClose}>
            <RecipeImage large categories={recipe.categories} path={recipe.image_path} />
            <span className="grid-title">{recipe.title}</span>
            <Facts recipe={recipe} />
          </Link>
          <div className="random-actions">
            <button className="btn primary" onClick={() => setPlanning(true)}>Einplanen</button>
            <button className="btn" onClick={onAgain}>Ein anderes</button>
          </div>
          {canShake && !shakes && (
            <p className="small muted">
              Das geht auch mit Schütteln, überall in der App. <button className="text-btn" onClick={turnShakeOn}>Schütteln einschalten</button>
            </p>
          )}
        </>
      ) : <p>Gib einem Rezept die Kategorie Hauptgang, dann erscheint es hier als Vorschlag.</p>}
    </Sheet>
  );
}
