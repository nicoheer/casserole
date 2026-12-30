import { type ReactNode, useMemo, useState } from "react";
import { Link } from "react-router";
import { IconClose, IconFold, IconMinus, IconPlus, IconShare } from "../components/Icons.tsx";
import { Empty, Sheet, toast } from "../components/ui.tsx";
import { byAisle, shoppingItems } from "../lib/shopping.ts";
import { useShopping } from "../lib/shoppingList.ts";
import { usePlanState } from "../lib/plan.ts";
import { useStore } from "../lib/store.tsx";
import type { Recipe } from "../lib/types.ts";

function Portions({ recipe: r, factor, onChange }: { recipe: Recipe; factor: number; onChange: (factor: number) => void }) {
  const now = (r.servings ?? 1) * factor;
  const step = r.servings && r.servings >= 20 ? Math.round(r.servings / 4) : 1;
  const label = r.servings ? `${Number(now.toFixed(2))} ${r.servings_unit ?? "Portionen"}` : `${Number(now.toFixed(2))} ×`;
  const set = (n: number) => onChange(n / (r.servings ?? 1));
  return (
    <div className="servings">
      <button className="round-btn" aria-label={`${r.title}: weniger`} disabled={now <= step} onClick={() => set(Math.max(1, Math.ceil(now - step)))}><IconMinus size={18} /></button>
      <span aria-live="polite">{label}</span>
      <button className="round-btn" aria-label={`${r.title}: mehr`} onClick={() => set(Math.floor(now + step))}><IconPlus size={18} /></button>
    </div>
  );
}

const CLOSED = "casserole.zugeklappt";
const readClosed = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(CLOSED) ?? "[]");
  } catch {
    return [];
  }
};

/** Zuklappbare Abteilung. Was zu ist, bleibt auf diesem Gerät zu. */
function Aisle({ id, label, open: left, children }: { id: string; label: string; open: number; children: ReactNode }) {
  const [open, setOpen] = useState(() => !readClosed().includes(id));
  return (
    <details className="aisle" open={open} onToggle={(e) => {
      const now = e.currentTarget.open;
      if (now === open) return;
      setOpen(now);
      try {
        localStorage.setItem(CLOSED, JSON.stringify([...readClosed().filter((c) => c !== id), ...(now ? [] : [id])]));
      } catch { /* gesperrt: gilt dann bis zum Verlassen */ }
    }}>
      <summary><h2>{label}</h2>{!open && <span className="small muted">{left ? `Noch ${left}` : "Alles im Korb"}</span>}<IconFold size={20} /></summary>
      {children}
    </details>
  );
}

export function Shopping() {
  const { recipes: all, me, offline } = useStore();
  const plan = usePlanState(me);
  const others = plan.members.filter((m) => m.id !== me).map((m) => m.name);
  const list = useShopping(me);
  const recipes = useMemo(() => all.filter((r) => list.recipes[r.id]).sort((a, b) => a.title.localeCompare(b.title, "de-CH")), [all, list.recipes]);
  const items = useMemo(
    () => shoppingItems(recipes.map((r) => ({ title: r.title, factor: list.recipes[r.id], ingredients: r.ingredients }))),
    [recipes, list.recipes],
  );
  const missing = Object.keys(list.recipes).length - recipes.length;
  const aisles = byAisle(items);
  const isDone = (i: (typeof items)[number]) => list.done[i.key] === i.amount;
  const open = items.filter((i) => !isDone(i)).length + list.extra.filter((e) => !e.done).length;
  const total = items.length + list.extra.length;
  // Beim Zusammenstellen offen, beim Einkaufen zu
  const [showRecipes] = useState(open === total);
  const [clearing, setClearing] = useState(false);

  if (!recipes.length && !list.extra.length && !missing) {
    return (
      <main className="page">
        <Empty title="Die Einkaufsliste ist leer">
          <p>Wähl die Rezepte, die du kochen willst. Casserole zählt die Zutaten zusammen.</p>
          <Link className="btn primary" to="/?wahl=1">Rezepte wählen</Link>
          <Link className="btn" to="/woche">Aus dem Wochenplan</Link>
        </Empty>
      </main>
    );
  }

  const send = async () => {
    const line = (amount: string, name: string) => `- ${[amount, name].filter(Boolean).join(" ")}`;
    const blocks = aisles.map((a) => [a.label, ...a.items.filter((i) => !isDone(i)).map((i) => line(i.amount, i.name))]);
    blocks.push(["Ausserdem", ...list.extra.filter((e) => !e.done).map((e) => line("", e.text))]);
    const text = ["Einkaufsliste", ...blocks.filter((b) => b.length > 1).map((b) => b.join("\n"))].join("\n\n");
    if (navigator.share) {
      try {
        return await navigator.share({ text });
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      toast("Liste kopiert");
    } catch {
      toast("Kopieren ist hier nicht möglich");
    }
  };

  return (
    <main className="page narrow">
      <div className="page-head">
        <h1>Einkaufsliste</h1>
        <p className="lead" role="status">{open ? `Noch ${open} von ${total}` : "Alles im Korb"}</p>
        {others.length > 0 && <p className="muted">Gemeinsam mit <b>{others.join(", ")}</b></p>}
        {offline && plan.waiting > 0 && <p className="small muted">Du kannst weiter abhaken. Abgeglichen wird, sobald du wieder Empfang hast.</p>}
        <div className="actions">
          <button className="btn" onClick={send} disabled={!open}><IconShare size={18} /> Liste verschicken</button>
          <button className="text-btn" onClick={() => setClearing(true)}>Liste leeren</button>
        </div>
      </div>

      {missing > 0 && <p className="note">Die Zutaten von {missing === 1 ? "einem Rezept" : `${missing} Rezepten`} fehlen hier. {missing === 1 ? "Es ist" : "Sie sind"} nicht mit dir geteilt.</p>}
      {recipes.length > 0 ? (
        <details className="shop-recipes" open={showRecipes}>
          <summary>{recipes.length === 1 ? "Für 1 Rezept" : `Für ${recipes.length} Rezepte`}</summary>
          <ul>
            {recipes.map((r) => (
              <li key={r.id}>
                <Link to={`/rezept/${r.id}`}>{r.title}</Link>
                <Portions recipe={r} factor={list.recipes[r.id]} onChange={(f) => list.setFactor(r.id, f)} />
                <button className="icon-btn" aria-label={`${r.title} entfernen`} onClick={() => list.removeRecipe(r.id)}><IconClose size={20} /></button>
              </li>
            ))}
          </ul>
          <Link className="btn small-btn" to="/?wahl=1">Rezepte ändern</Link>
        </details>
      ) : <p className="center"><Link className="btn" to="/?wahl=1">Rezepte wählen</Link></p>}

      {aisles.map((a) => (
        <Aisle key={a.id} id={a.id} label={a.label} open={a.items.filter((i) => !isDone(i)).length}>
          <ul>
            {a.items.map((i) => {
              const done = isDone(i);
              return (
                <li key={i.key}>
                  <label className="buy">
                    <input type="checkbox" checked={done} onChange={() => list.setDone(i.key, done ? null : i.amount)} />
                    <span className="buy-name">{i.name}{recipes.length > 1 && <span className="small muted">{i.recipes.join(", ")}</span>}</span>
                    <b>{i.amount}</b>
                  </label>
                </li>
              );
            })}
          </ul>
        </Aisle>
      ))}

      <Aisle id="extra" label="Ausserdem" open={list.extra.filter((e) => !e.done).length}>
        <ul>
          {list.extra.map((e) => (
            <li key={e.id}>
              <label className="buy">
                <input type="checkbox" checked={e.done} onChange={() => list.toggleExtra(e.id)} />
                <span className="buy-name">{e.text}</span>
              </label>
            </li>
          ))}
        </ul>
        <form className="inline-form" onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const text = String(new FormData(form).get("text")).trim();
          if (text) list.addExtra(text);
          form.reset();
        }}>
          <input className="field" name="text" maxLength={120} placeholder="Servietten" aria-label="Weiteres für den Einkauf" autoComplete="off" enterKeyHint="done" />
          <button className="btn">Hinzufügen</button>
        </form>
      </Aisle>

      {clearing && (
        <Sheet title="Liste leeren?" onClose={() => setClearing(false)}>
          <p>Alle Rezepte, Haken und eigenen Einträge verschwinden von der Einkaufsliste{others.length > 0 && `, auch bei ${others.join(", ")}`}. Die Rezepte selbst bleiben.</p>
          <button className="btn danger wide" onClick={() => {
            list.clear();
            setClearing(false);
          }}>Liste leeren</button>
        </Sheet>
      )}
    </main>
  );
}
