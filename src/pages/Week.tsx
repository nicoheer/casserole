import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { IconBack, IconCart, IconEdit, IconPlus } from "../components/Icons.tsx";
import { Facts, RecipeSearch, usePlan } from "../components/Planning.tsx";
import { RecipeImage } from "../components/RecipeImage.tsx";
import { Sheet } from "../components/ui.tsx";
import { useShopping } from "../lib/shoppingList.ts";
import { useStore } from "../lib/store.tsx";
import { addDays, dayNumber, daysFrom, dayText, isDay, isoDay, mondayOf, weekday, weekName, weekText } from "../lib/week.ts";

export function Week() {
  const { me } = useStore();
  const { on, setDay, swap } = usePlan();
  const shopping = useShopping(me);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [editing, setEditing] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const today = isoDay();
  const asked = params.get("w");
  const monday = mondayOf(isDay(asked) ? asked : today);
  const days = daysFrom(monday);
  const go = (week: string) => setParams(week === mondayOf(today) ? {} : { w: week }, { replace: true });

  // Vergangenes nur, wenn es schon auf der Liste dieser Woche steht. Sonst änderten sich bereits gekaufte Mengen.
  const onList = shopping.week?.monday === monday;
  const toBuy = days.filter((d) => on(d) && (d >= today || (onList && shopping.week!.counts[on(d)!.id])));
  const skipped = days.filter((d) => on(d) && !toBuy.includes(d)).length;

  const makeList = (replace: boolean) => {
    const counts: Record<string, number> = {};
    for (const d of toBuy) counts[on(d)!.id] = (counts[on(d)!.id] ?? 0) + 1;
    shopping.setWeek(monday, counts, replace);
    navigate("/einkauf");
  };

  const current = editing ? on(editing) : undefined;
  return (
    <main className="page narrow">
      <div className="week-head">
        <button className="icon-btn" aria-label="Woche davor" onClick={() => go(addDays(monday, -7))}><IconBack /></button>
        <div>
          <h1>{weekName(monday, today)}</h1>
          <p className="muted">{weekText(monday)}</p>
        </div>
        <button className="icon-btn flip" aria-label="Woche danach" onClick={() => go(addDays(monday, 7))}><IconBack /></button>
      </div>

      <ol className="week">
        {days.map((day) => {
          const r = on(day);
          return (
            <li key={day} className={day === today ? "today" : day < today ? "past" : undefined}>
              <span className="week-day"><b>{weekday(day).slice(0, 2)}</b><span>{dayNumber(day)}</span></span>
              {r ? (
                <>
                  <Link to={`/rezept/${r.id}`} className="week-recipe">
                    <RecipeImage categories={r.categories} path={r.image_path} />
                    <span><span className="grid-title">{r.title}</span><Facts recipe={r} /></span>
                  </Link>
                  <button className="icon-btn" aria-label={`${weekday(day)} ändern`} onClick={() => setEditing(day)}><IconEdit size={20} /></button>
                </>
              ) : (
                <button className="week-empty" onClick={() => setEditing(day)} aria-label={`${weekday(day)}: Rezept wählen`}><IconPlus size={18} /> Rezept wählen</button>
              )}
            </li>
          );
        })}
      </ol>

      <div className="week-actions">
        <button className="btn primary" disabled={!toBuy.length} onClick={() => {
          const other = Object.keys(shopping.recipes).length > 0 && !onList;
          if (other) setAsking(true);
          else makeList(true);
        }}><IconCart size={20} /> Einkaufsliste für die Woche</button>
        <Link className="btn" to={`/vorschlaege?w=${monday < mondayOf(today) ? mondayOf(today) : monday}`}>Vorschläge durchsehen</Link>
      </div>
      {skipped > 0 && toBuy.length > 0 && <p className="small muted center week-note">Vergangene Tage kommen nicht auf die Liste.</p>}

      {editing && (
        <Sheet title={dayText(editing)} onClose={() => setEditing(null)}>
          {current && (
            <section className="week-edit">
              <p>Geplant ist «{current.title}».</p>
              <div className="chips wrap" role="group" aria-label="Auf einen anderen Tag legen">
                {days.filter((d) => d !== editing).map((d) => (
                  <button key={d} type="button" className="chip" aria-label={`Auf ${weekday(d)} legen`} onClick={() => {
                    swap(editing, d);
                    setEditing(null);
                  }}>{weekday(d).slice(0, 2)}</button>
                ))}
              </div>
              <p className="small muted">Tippe auf einen Tag, um es zu verschieben. Ist er belegt, tauschen die beiden.</p>
              <button className="text-btn" onClick={() => {
                setDay(editing, null);
                setEditing(null);
              }}>Aus dem Plan nehmen</button>
            </section>
          )}
          <RecipeSearch onPick={(r) => {
            setDay(editing, r.id);
            setEditing(null);
          }} />
        </Sheet>
      )}
      {asking && (
        <Sheet title="Es gibt schon eine Einkaufsliste" onClose={() => setAsking(false)}>
          <p>Darauf {Object.keys(shopping.recipes).length === 1 ? "steht ein Rezept" : `stehen ${Object.keys(shopping.recipes).length} Rezepte`}, die nicht aus dieser Woche sind.</p>
          <button className="btn primary wide" onClick={() => makeList(true)}>Durch diese Woche ersetzen</button>
          <button className="btn wide" onClick={() => makeList(false)}>Diese Woche dazunehmen</button>
        </Sheet>
      )}
    </main>
  );
}
