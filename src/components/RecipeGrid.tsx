import { Link, useViewTransitionState } from "react-router";
import { useRatings } from "../lib/store.tsx";
import type { Recipe } from "../lib/types.ts";
import { RecipeImage } from "./RecipeImage.tsx";
import { StarBadge } from "./Stars.tsx";
import { minutesText } from "../lib/format.ts";

function Item({ recipe: r, rating, note }: { recipe: Recipe; rating: number | null; note?: string }) {
  const to = `/rezept/${r.id}`;
  const moving = useViewTransitionState(to);
  return (
    <li>
      <Link to={to} viewTransition className="grid-item">
        <RecipeImage categories={r.categories} path={r.image_path} style={moving ? { viewTransitionName: "photo" } : undefined} />
        <span className="grid-title">{r.title}</span>
        <span className="grid-meta">
          {note ?? (
            <>
              {rating !== null && <StarBadge value={rating} />}
              {r.total_minutes !== null && <span>{minutesText(r.total_minutes)}</span>}
            </>
          )}
        </span>
      </Link>
    </li>
  );
}

export function RecipeGrid({ recipes, note }: { recipes: Recipe[]; note?: (r: Recipe) => string }) {
  const ratings = useRatings();
  return (
    <ul className="grid">
      {recipes.map((r) => <Item key={r.id} recipe={r} rating={ratings.get(r.id)?.average ?? null} note={note?.(r)} />)}
    </ul>
  );
}
