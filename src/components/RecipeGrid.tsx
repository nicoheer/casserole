import { Link, useViewTransitionState } from "react-router";
import { useRatings } from "../lib/store.tsx";
import type { Recipe } from "../lib/types.ts";
import { EntryMark } from "./EntryMark.tsx";
import { IconCheck } from "./Icons.tsx";
import { RecipeImage } from "./RecipeImage.tsx";
import { StarBadge } from "./Stars.tsx";
import { minutesText } from "../lib/format.ts";

/** Zum Anwählen statt Öffnen */
export type Pick = { ids: ReadonlySet<string>; toggle: (id: string) => void };

function Item({ recipe: r, rating, note, pick }: { recipe: Recipe; rating: number | null; note?: string; pick?: Pick }) {
  const to = `/rezept/${r.id}`;
  const moving = useViewTransitionState(to);
  const content = (
    <>
      <span className="grid-photo">
        <RecipeImage categories={r.categories} path={r.image_path} style={moving ? { viewTransitionName: "photo" } : undefined} />
        <EntryMark recipeId={r.id} />
      </span>
      <span className="grid-title">{r.title}</span>
      <span className="grid-meta">
        {note ?? (
          <>
            {rating !== null && <StarBadge value={rating} />}
            {r.total_minutes !== null && <span>{minutesText(r.total_minutes)}</span>}
          </>
        )}
      </span>
    </>
  );
  return (
    <li>
      {pick ? (
        <button type="button" className="grid-item grid-pick" aria-pressed={pick.ids.has(r.id)} onClick={() => pick.toggle(r.id)}>
          {content}
          <span className="pick-mark"><IconCheck size={20} /></span>
        </button>
      ) : <Link to={to} viewTransition className="grid-item">{content}</Link>}
    </li>
  );
}

export function RecipeGrid({ recipes, note, pick }: { recipes: Recipe[]; note?: (r: Recipe) => string | undefined; pick?: Pick }) {
  const ratings = useRatings();
  return (
    <ul className="grid">
      {recipes.map((r) => <Item key={r.id} recipe={r} rating={ratings.get(r.id)?.average ?? null} note={note?.(r)} pick={pick} />)}
    </ul>
  );
}
