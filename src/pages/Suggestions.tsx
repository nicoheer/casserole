import { useState } from "react";
import { Link } from "react-router";
import { RecipeGrid } from "../components/RecipeGrid.tsx";
import { Empty } from "../components/ui.tsx";
import { agoText } from "../lib/format.ts";
import { byLongestUnopened, useStore } from "../lib/store.tsx";

// Die Liste bleibt stehen, bis man neue verlangt. Sonst würde ein Rezept verschwinden,
// sobald man es öffnet und zurückgeht.
let shown: string[] | null = null;
let seen: Record<string, string> = {};

export function Suggestions() {
  const { recipes, opens } = useStore();
  const [, redraw] = useState(0);

  const pick = (skip: string[]) => {
    const order = [...recipes].sort(byLongestUnopened(opens));
    const rest = order.filter((r) => !skip.includes(r.id));
    shown = (rest.length ? rest : order).slice(0, 10).map((r) => r.id);
    seen = { ...opens };
  };
  if (!shown?.some((id) => recipes.some((r) => r.id === id)) && recipes.length) pick([]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const list = (shown ?? []).flatMap((id) => recipes.find((r) => r.id === id) ?? []);

  return (
    <main className="page">
      <div className="page-head">
        <h1>Wieder mal kochen?</h1>
        <p className="lead">
          {list.length === 1 ? "Dieses Rezept hast" : `Diese ${list.length || 10} Rezepte hast`} du am längsten nicht mehr geöffnet.
        </p>
      </div>
      {list.length ? (
        <>
          <RecipeGrid recipes={list} note={(r) => (seen[r.id] ? `Zuletzt ${agoText(seen[r.id])}` : "Noch nie geöffnet")} />
          {recipes.length > 10 && (
            <p className="center">
              <button className="btn" onClick={() => {
                const next = [...skipped, ...(shown ?? [])];
                const all = next.length >= recipes.length;
                pick(all ? [] : next);
                setSkipped(all ? [] : next);
                redraw((n) => n + 1);
                window.scrollTo({ top: 0 });
              }}>
                10 andere zeigen
              </button>
            </p>
          )}
        </>
      ) : (
        <Empty title="Noch keine Vorschläge">
          <p>Sobald du Rezepte gesammelt hast, findest du hier die vergessenen.</p>
          <Link className="btn primary" to="/neu">Rezept erfassen</Link>
        </Empty>
      )}
    </main>
  );
}
