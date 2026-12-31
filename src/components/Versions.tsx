import { useEffect, useState } from "react";
import { agoText, dateText } from "../lib/format.ts";
import { amountText } from "../lib/ingredients.ts";
import { useStore } from "../lib/store.tsx";
import { errorText, supabase } from "../lib/supabase.ts";
import type { Recipe, Version } from "../lib/types.ts";
import { ErrorNote, Sheet, toast, useAction } from "./ui.tsx";

/** Was früher im Rezept stand, die neusten zuerst. Zurückholen macht aus dem jetzigen Stand wieder eine frühere Fassung. */
export function VersionsSheet({ recipe, onClose }: { recipe: Recipe; onClose: () => void }) {
  const { people, me, saveRecipe } = useStore();
  const [list, setList] = useState<Version[] | null>(null);
  const [shown, setShown] = useState<Version | null>(null);
  const { busy, error, run, setError } = useAction();
  useEffect(() => {
    void supabase.from("recipe_versions").select("id,saved_by,saved_at,data").eq("recipe_id", recipe.id).order("id", { ascending: false })
      .then(({ data, error }) => (error ? setError(errorText(error)) : setList(data as Version[])));
  }, [recipe.id, setError]);
  const who = (v: Version) => (v.saved_by === me ? "dir" : (v.saved_by && people[v.saved_by]) || "jemandem");

  if (shown) {
    const d = shown.data;
    return (
      <Sheet title={d.title} onClose={() => setShown(null)}>
        <p className="small muted">Fassung von {who(shown)}, {dateText(shown.saved_at)}</p>
        {d.ingredients.length > 0 && <ul className="version-list">{d.ingredients.map((i, n) => <li key={n}>{"group" in i ? <b>{i.group}</b> : `${amountText(i, 1)} ${i.name}`}</li>)}</ul>}
        {d.steps.length > 0 && <ol className="steps-s">{d.steps.map((s, n) => <li key={n}>{s}</li>)}</ol>}
        {d.notes && <p>{d.notes}</p>}
        <ErrorNote>{error}</ErrorNote>
        <button className="btn primary wide" disabled={busy} onClick={() => run(async () => {
          await saveRecipe({ id: recipe.id, fields: { ...d, source_type: recipe.source_type }, basedOn: recipe.updated_at });
          toast("Frühere Fassung zurückgeholt");
          onClose();
        })}>Diese Fassung zurückholen</button>
        <button className="btn wide" onClick={() => setShown(null)}>Zurück</button>
      </Sheet>
    );
  }
  return (
    <Sheet title="Frühere Fassungen" onClose={onClose}>
      <p className="muted">Die letzten 20 Fassungen bleiben erhalten, ohne Bild.</p>
      <ErrorNote>{error}</ErrorNote>
      {list?.length === 0 && <p>Am Text dieses Rezepts hat sich noch nichts geändert.</p>}
      {list && list.length > 0 && (
        <ul className="rows">
          {list.map((v) => (
            <li key={v.id}>
              <span>{v.data.title}<br /><span className="small muted">Von {who(v)}, {agoText(v.saved_at)}</span></span>
              <button className="btn small-btn" onClick={() => setShown(v)}>Ansehen</button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
