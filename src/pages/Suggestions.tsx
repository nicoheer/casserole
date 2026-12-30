import { type PointerEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { EntryMark } from "../components/EntryMark.tsx";
import { IconBack, IconDice, IconDown, IconUndo, IconUp } from "../components/Icons.tsx";
import { Facts, NOT_SHARED, usePlan } from "../components/Planning.tsx";
import { PlannerTabs } from "../components/PlannerTabs.tsx";
import { RecipeImage } from "../components/RecipeImage.tsx";
import { StarBadge } from "../components/Stars.tsx";
import { Empty } from "../components/ui.tsx";
import { COURSES } from "../lib/categories.ts";
import { agoText } from "../lib/format.ts";
import { openRandom } from "../lib/random.ts";
import { seasonInfo, seasonsText } from "../lib/seasons.ts";
import { byLongestUnopened, useRatings, useStore } from "../lib/store.tsx";
import type { Recipe } from "../lib/types.ts";
import { addDays, dayNumber, daysFrom, freeDay, isDay, isoDay, mondayOf, monthText, weekday, weekName } from "../lib/week.ts";

// Eine Runde durch die Rezepte. Sie bleibt bestehen, wenn man zwischendurch eines öffnet und zurückkommt.
// Rauf plant ein, runter bringt das nächste. Jede Woche zählt für sich:
// Was in einer anderen Woche geplant oder übersprungen ist, kommt wieder.
type Step = { id: string; week: string; day?: string; before?: string };
let round: { userId: string; opens: Record<string, string>; steps: Step[] } | null = null;

const OUT = 200;
const FAR = 110;

function Card({ recipe: r, note, rating, target, leaving, onDecide }: {
  recipe: Recipe; note: string; rating: number | null; target: string; leaving: "up" | "down" | null; onDecide: (way: "up" | "down") => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; t: number; moved: boolean } | null>(null);
  const navigate = useNavigate();

  const move = (dy: number, dx = 0) => {
    const s = ref.current!.style;
    s.setProperty("--dy", `${dy}px`);
    s.setProperty("--dx", `${dx * 0.35}px`);
    s.setProperty("--turn", `${dx / 40}deg`);
    s.setProperty("--up", String(Math.min(1, Math.max(0, -dy / FAR))));
    s.setProperty("--down", String(Math.min(1, Math.max(0, dy / FAR))));
  };
  const end = (e: PointerEvent, cancelled = false) => {
    const d = drag.current;
    drag.current = null;
    ref.current!.classList.remove("dragging");
    if (!d || leaving) return;
    const dy = e.clientY - d.y;
    const speed = dy / Math.max(1, e.timeStamp - d.t);
    const far = Math.abs(dy) > FAR || (Math.abs(dy) > 40 && Math.abs(speed) > 0.5);
    if (!cancelled && far && Math.abs(dy) > Math.abs(e.clientX - d.x)) onDecide(dy < 0 ? "up" : "down");
    else {
      move(0);
      if (!cancelled && !d.moved) navigate(`/rezept/${r.id}`);
    }
  };

  return (
    <div
      ref={ref}
      className={`swipe-card${leaving ? ` leave-${leaving}` : ""}`}
      onPointerDown={(e) => {
        if (leaving || e.button) return;
        drag.current = { x: e.clientX, y: e.clientY, t: e.timeStamp, moved: false };
        ref.current!.setPointerCapture(e.pointerId);
        ref.current!.classList.add("dragging");
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) d.moved = true;
        if (d.moved) move(e.clientY - d.y, e.clientX - d.x);
      }}
      onPointerUp={end}
      onPointerCancel={(e) => end(e, true)}
      // Antippen ist oben schon behandelt. Nach dem Ziehen darf der Titel nicht noch als Link gelten.
      onClickCapture={(e) => e.detail > 0 && e.preventDefault()}
    >
      <RecipeImage large categories={r.categories} path={r.image_path} />
      <EntryMark recipeId={r.id} />
      <div className="swipe-text">
        <h2><Link to={`/rezept/${r.id}`} draggable={false}>{r.title}</Link></h2>
        <span className="swipe-facts">{rating !== null && <StarBadge value={rating} />}<Facts recipe={r} /></span>
        <span className="small muted">Saison: {seasonsText(seasonInfo(r).seasons)}. {note}.</span>
      </div>
      <span className="swipe-stamp up" aria-hidden="true">Für {target} einplanen</span>
      <span className="swipe-stamp down" aria-hidden="true">Nächstes Rezept</span>
    </div>
  );
}

export function Suggestions() {
  const { recipes, opens, me } = useStore();
  const { on, taken, setDay, days: plan } = usePlan();
  const ratings = useRatings();
  const [params, setParams] = useSearchParams();
  const [, redraw] = useState(0);
  // Aus dem Plan heraus kommt der Tag gleich mit
  const [picked, setPicked] = useState<string | null>(isDay(params.get("d")) ? params.get("d") : null);
  const [leaving, setLeaving] = useState<"up" | "down" | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  if (round?.userId !== me) round = { userId: me, opens, steps: [] };
  const { steps, opens: frozen } = round;
  const course = params.get("k") ?? "";
  const today = isoDay();
  const set = (key: string, value: string) => setParams((p) => {
    if (value) p.set(key, value);
    else p.delete(key);
    return p;
  }, { replace: true });

  // Ziel ist der gewählte Tag, sonst der nächste freie. Ist die Woche voll, gibt es keines: Weiter geht es nur von Hand.
  const asked = params.get("w");
  const monday = mondayOf(isDay(asked) && asked >= mondayOf(today) ? asked : today);
  const chosen = picked && picked >= today && mondayOf(picked) === monday ? picked : null;
  const target = chosen ?? freeDay(monday, taken, today);
  const goTo = (week: string) => {
    setPicked(null);
    set("w", week);
  };

  const courses = useMemo(() => COURSES.filter((c) => recipes.some((r) => r.categories.includes(c.id))), [recipes]);
  const planned = new Set(daysFrom(monday).map((d) => plan[d]));
  const gone = new Set(steps.filter((s) => s.week === monday).map((s) => s.id));
  const deck = recipes.filter((r) => !gone.has(r.id) && !planned.has(r.id) && (!course || r.categories.includes(course)))
    .sort(byLongestUnopened(frozen));
  const card = deck[0];

  const decide = useCallback((way: "up" | "down") => {
    if (!card || !target || leaving) return;
    setLeaving(way);
    timer.current = setTimeout(() => {
      if (way === "up") {
        steps.push({ id: card.id, week: monday, day: target, before: plan[target] });
        setDay(target, card.id);
        setPicked(null);
      } else steps.push({ id: card.id, week: monday });
      setLeaving(null);
      redraw((n) => n + 1);
    }, OUT);
  }, [card, leaving, steps, target, plan, setDay, monday]);

  const undo = () => {
    const last = steps.pop();
    if (!last) return;
    if (last.day && plan[last.day] === last.id) setDay(last.day, last.before ?? null);
    if (last.week !== monday) set("w", last.week);
    setPicked(null);
    redraw((n) => n + 1);
  };

  // Der mitgebrachte Tag gilt nur für das erste Rezept, nicht nochmals nach dem Neuladen
  useEffect(() => {
    if (params.has("d")) set("d", "");
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]") || (e.target as HTMLElement).closest("input, select, textarea")) return;
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      decide(e.key === "ArrowUp" ? "up" : "down");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decide]);

  if (!recipes.length) {
    return (
      <main className="page">
        <Empty title="Noch keine Vorschläge">
          <p>Sobald du Rezepte gesammelt hast, kannst du sie hier durchsehen und einplanen.</p>
          <Link className="btn primary" to="/neu">Rezept erfassen</Link>
        </Empty>
      </main>
    );
  }

  return (
    <main className="page swipe-page">
      <div className="swipe-head">
        <h1 className="visually-hidden">Vorschläge</h1>
        <PlannerTabs monday={monday} />
        <button className="icon-btn" aria-label="Zufälliger Hauptgang" title="Zufälliger Hauptgang" onClick={openRandom}><IconDice /></button>
        <select className="sort" value={course} onChange={(e) => set("k", e.target.value)} aria-label="Gang">
          <option value="">Alle Gänge</option>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select>
      </div>

      <div className="strip" role="group" aria-label={`Tag zum Einplanen, ${weekName(monday, today)}`}>
        <p className="strip-month">{monthText(monday)}</p>
        <button className="icon-btn" aria-label="Woche davor" disabled={monday <= mondayOf(today)} onClick={() => goTo(addDays(monday, -7))}><IconBack size={20} /></button>
        {daysFrom(monday).map((d) => (
          <button key={d} className="strip-day" disabled={d < today} aria-pressed={d === target}
            aria-label={`${weekday(d)}, ${on(d)?.title ?? (taken(d) ? NOT_SHARED : "frei")}`} onClick={() => setPicked(d)}>
            <span>{weekday(d).slice(0, 2)}</span>
            {on(d) ? <RecipeImage categories={on(d)!.categories} path={on(d)!.image_path} /> : <b className={taken(d) ? "strip-taken" : undefined}>{dayNumber(d)}</b>}
          </button>
        ))}
        <button className="icon-btn flip" aria-label="Woche danach" onClick={() => goTo(addDays(monday, 7))}><IconBack size={20} /></button>
      </div>

      {!target ? (
        <Empty title={`${weekName(monday, today)} ist voll geplant`}>
          <p>Tippe oben auf einen Tag, um sein Rezept zu ersetzen.</p>
          <Link className="btn primary" to={`/woche?w=${monday}`}>Zum Wochenplan</Link>
          <button className="btn" onClick={() => goTo(addDays(monday, 7))}>Nächste Woche planen</button>
          {steps.length > 0 && <button className="btn" onClick={undo}><IconUndo size={20} /> Rückgängig</button>}
        </Empty>
      ) : card ? (
        <>
          <div className="swipe-stack">
            {deck[1] && (
              <div className="swipe-card behind" aria-hidden="true" key={deck[1].id}>
                <RecipeImage large categories={deck[1].categories} path={deck[1].image_path} />
                <div className="swipe-text"><span className="behind-title">{deck[1].title}</span></div>
              </div>
            )}
            <Card key={`${card.id}-${steps.length}`} recipe={card} leaving={leaving} onDecide={decide} target={weekday(target)}
              rating={ratings.get(card.id)?.average ?? null}
              note={frozen[card.id] ? `Zuletzt geöffnet ${agoText(frozen[card.id])}` : "Noch nie geöffnet"} />
          </div>
          <div className="swipe-actions">
            <button className="btn" onClick={() => decide("down")} aria-label="Nächstes Rezept"><IconDown size={20} /> <span>Nächstes<br />Rezept</span></button>
            <button className="icon-btn" onClick={undo} disabled={!steps.length} aria-label="Rückgängig" title="Rückgängig"><IconUndo /></button>
            <button className="btn primary" onClick={() => decide("up")} aria-label={`Für ${weekday(target)} einplanen`}><IconUp size={20} /> <span>Für {weekday(target)}<br />einplanen</span></button>
          </div>
        </>
      ) : (
        <Empty title="Das waren alle">
          <p>{course ? "In diesem Gang gibt es keine weiteren Rezepte." : "Du hast für diese Woche alle Rezepte durchgesehen."}</p>
          <Link className="btn primary" to={`/woche?w=${monday}`}>Zum Wochenplan</Link>
          {gone.size > 0 && <button className="btn" onClick={() => {
            // Nur diese Woche beginnt neu
            round = { userId: me, opens, steps: steps.filter((s) => s.week !== monday) };
            redraw((n) => n + 1);
          }}>Nochmal von Anfang</button>}
        </Empty>
      )}
    </main>
  );
}
