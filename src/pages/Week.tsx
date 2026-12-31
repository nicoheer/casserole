import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { IconBack, IconCart, IconEdit, IconPlus, IconShare } from "../components/Icons.tsx";
import { Facts, NOT_SHARED, RecipeSearch, usePlan } from "../components/Planning.tsx";
import { PlannerTabs } from "../components/PlannerTabs.tsx";
import { RecipeImage } from "../components/RecipeImage.tsx";
import { ShareSheet } from "../components/ShareSheet.tsx";
import { Sheet } from "../components/ui.tsx";
import { useShopping } from "../lib/shoppingList.ts";
import { useStore } from "../lib/store.tsx";
import { addDays, dayNumber, daysFrom, dayText, isDay, isoDay, mondayOf, weekday, weekName, weekText } from "../lib/week.ts";
import { useSwipe } from "../lib/useSwipe.ts";

export function Week() {
  const { me, offline } = useStore();
  const { planId, menus, others, waiting, add, remove, move, replace } = usePlan();
  const shopping = useShopping(me);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  /** Tag, für den ein Menü gewählt wird, und das Menü, wenn eines geändert wird */
  const [editing, setEditing] = useState<{ day: string; id?: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const [sharing, setSharing] = useState(false);
  const today = isoDay();
  const asked = params.get("w");
  const monday = mondayOf(isDay(asked) ? asked : today);
  const days = daysFrom(monday);
  const go = (week: string) => setParams(week === mondayOf(today) ? {} : { w: week }, { replace: true });
  const swipe = useSwipe(monday, (step) => go(addDays(monday, step * 7)));

  // Vergangenes nur, wenn es schon auf der Liste dieser Woche steht. Sonst änderten sich bereits gekaufte Mengen.
  const onList = shopping.week?.monday === monday;
  const from = (onList && shopping.week!.from) || today;
  const all = days.flatMap((day) => menus(day).flatMap((m) => (m.recipe ? [{ day, id: m.id }] : [])));
  const toBuy = all.filter((m) => m.day >= today || (onList && m.day >= (shopping.week!.from ?? monday) && shopping.week!.counts[m.id]));
  const skipped = all.length - toBuy.length;

  const makeList = (replace: boolean) => {
    const counts: Record<string, number> = {};
    for (const { id } of toBuy) counts[id] = (counts[id] ?? 0) + 1;
    shopping.setWeek(monday, counts, replace, from);
    navigate("/einkauf");
  };

  const close = () => setEditing(null);
  const current = editing?.id ? menus(editing.day).find((m) => m.id === editing.id)?.recipe : undefined;
  return (
    <main className="page narrow planner">
      <div className="planner-head">
        <PlannerTabs monday={monday} />
        <button className="btn small-btn" disabled={!planId} onClick={() => setSharing(true)}><IconShare size={18} /> Plan teilen</button>
      </div>
      <div className="week-page" {...swipe}>
      <div className="week-head">
        <button className="icon-btn" aria-label="Woche davor" onClick={() => go(addDays(monday, -7))}><IconBack /></button>
        <div>
          <h1>{weekName(monday, today)}</h1>
          <p className="week-dates">{weekText(monday)}</p>
        </div>
        <button className="icon-btn flip" aria-label="Woche danach" onClick={() => go(addDays(monday, 7))}><IconBack /></button>
      </div>

      <p className="week-share muted">
        {others.length ? <>Gemeinsam mit <b>{others.map((m) => m.name).join(", ")}</b></> : "Nur du siehst diesen Plan."}
        {offline && waiting > 0 && " Änderungen gehen hinaus, sobald du wieder Empfang hast."}
      </p>

      <ol className="week">
        {days.map((day) => {
          const list = menus(day);
          return (
            <li key={day} className={day === today ? "today" : day < today ? "past" : undefined}>
              <span className="week-day"><b>{weekday(day).slice(0, 2)}</b><span>{dayNumber(day)}</span></span>
              <div className="week-menus">
                {list.map(({ id, recipe: r }) => (
                  <div key={id} className="week-menu">
                    {r ? (
                      <Link to={`/rezept/${r.id}`} className="week-recipe">
                        <RecipeImage categories={r.categories} path={r.image_path} />
                        <span><span className="grid-title">{r.title}</span><Facts recipe={r} /></span>
                      </Link>
                    ) : <span className="week-hidden muted">{NOT_SHARED}</span>}
                    <button className="icon-btn" aria-label={`${weekday(day)}, ${r?.title ?? NOT_SHARED}: ändern`} onClick={() => setEditing({ day, id })}><IconEdit size={20} /></button>
                  </div>
                ))}
                {list.length
                  ? <button className="week-more" onClick={() => setEditing({ day })} aria-label={`${weekday(day)}: weiteres Menü`}><IconPlus size={16} /> Weiteres Menü</button>
                  : <button className="week-empty" onClick={() => setEditing({ day })} aria-label={`${weekday(day)}: Rezept wählen`}><IconPlus size={18} /> Rezept wählen</button>}
              </div>
            </li>
          );
        })}
      </ol>
      </div>

      <div className="week-actions">
        <button className="btn primary" disabled={!toBuy.length} onClick={() => {
          const other = Object.keys(shopping.recipes).length > 0 && !onList;
          if (other) setAsking(true);
          else makeList(true);
        }}><IconCart size={20} /> Einkaufsliste für die Woche</button>
      </div>
      {skipped > 0 && toBuy.length > 0 && <p className="small muted center week-note">Vergangene Tage kommen nicht auf die Liste.</p>}

      {editing && (
        <Sheet title={dayText(editing.day)} onClose={close}>
          {editing.id && (
            <section className="week-edit">
              <p>{current ? `Geplant ist «${current.title}».` : "Dieses Rezept ist nicht mit dir geteilt."}</p>
              <div className="chips" role="group" aria-label="Auf einen anderen Tag legen">
                {days.filter((d) => d !== editing.day).map((d) => (
                  <button key={d} type="button" className="chip" aria-label={`Auf ${weekday(d)} legen`} onClick={() => {
                    move(editing.id!, editing.day, d);
                    close();
                  }}>{weekday(d).slice(0, 2)}</button>
                ))}
              </div>
              <p className="small muted">Tippe auf einen Tag, um es dorthin zu verschieben, oder wähle unten ein anderes Rezept.</p>
              <button className="text-btn" onClick={() => {
                remove(editing.day, editing.id!);
                close();
              }}>Aus dem Plan nehmen</button>
            </section>
          )}
          {!editing.id && editing.day >= today && <Link className="btn wide" to={`/woche/vorschlaege?w=${monday}&d=${editing.day}`}>Vorschläge für {weekday(editing.day)}</Link>}
          <RecipeSearch onPick={(r) => {
            if (editing.id) replace(editing.day, editing.id, r.id);
            else add(editing.day, r.id);
            close();
          }} />
        </Sheet>
      )}
      {sharing && <ShareSheet target={{ kind: "plan", id: planId }} onClose={() => setSharing(false)} />}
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
