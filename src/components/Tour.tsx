import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router";
import { categoryColor } from "../lib/categories.ts";
import { BookCover } from "./BookCover.tsx";
import {
  IconBook, IconCamera, IconCheck, IconDown, IconFile, IconLink, IconMinus, IconPen, IconPlus, IconPost, IconSearch, IconShare, IconUp, IconUser,
} from "./Icons.tsx";
import { Logo } from "./Pot.tsx";
import { RecipeImage } from "./RecipeImage.tsx";

const STORE = "casserole.einfuehrung";
let open: (() => void) | null = null;
/** Die Einführung nochmals zeigen, zum Beispiel aus dem Konto */
export const openTour = () => open?.();

const Row = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => <li>{icon}<span>{children}</span></li>;

/** Ab hier steht das Menü oben, siehe .nav in styles.css */
const WIDE = matchMedia("(min-width: 52rem)").matches;

// Jede Seite zeigt oben, wie es in der App aussieht, und sagt unten, was man damit macht
const SLIDES: { title: string; text: string; color: string; picture: ReactNode }[] = [
  {
    title: "Willkommen bei Casserole", color: "#b3141d",
    text: "Alle deine Rezepte an einem Ort. Hier siehst du in einer Minute, was die App kann.",
    picture: <Logo size={168} />,
  },
  {
    title: "Rezepte erfassen", color: categoryColor(["vorspeise"]),
    text: "Fotografiere ein Kochbuch, füge einen Link ein, nimm Screenshots von Instagram oder schreibe selbst. Zutaten und Schritte liest Casserole heraus.",
    picture: (
      <ul className="tour-rows">
        <Row icon={<IconCamera />}>Vom Foto</Row>
        <Row icon={<IconLink />}>Von einer Webseite</Row>
        <Row icon={<IconPost />}>Von Instagram</Row>
        <Row icon={<IconPen />}>Rezept schreiben</Row>
      </ul>
    ),
  },
  {
    title: "Schnell finden", color: "#f0b008",
    text: "Suche nach einem Rezept oder einer Zutat. Filtere nach Gang, Jahreszeit, Zeit und Sternen oder zeige nur Vegetarisches oder Veganes.",
    picture: (
      <div className="tour-find">
        <span className="tour-search"><IconSearch size={20} /> Kürbis</span>
        <div className="chips">
          <span className="chip" data-on>Hauptgang</span><span className="chip">Dessert</span><span className="chip">Herbst</span><span className="chip">Vegetarisch</span><span className="chip">Bis 30 Min.</span>
        </div>
      </div>
    ),
  },
  {
    title: "Kochen und festhalten", color: categoryColor(["hauptgang"]),
    text: "Stelle ein, für wie viele Personen du kochst, die Mengen rechnen sich um. Danach vergibst du Sterne und legst eigene Fotos und Bemerkungen dazu.",
    picture: (
      <div className="tour-cook">
        <RecipeImage categories={["hauptgang"]} />
        <span className="tour-servings"><i><IconMinus size={18} /></i> <b>4</b> Personen <i><IconPlus size={18} /></i></span>
        <span className="tour-note note-paper" data-paper={0}>Mit Pilzen noch feiner!</span>
      </div>
    ),
  },
  {
    title: "Woche planen", color: categoryColor(["salat"]),
    text: "Gib im Wochenplaner jedem Tag ein oder mehrere Menüs. Teilst du den Plan, könnt ihr ihn zu zweit bearbeiten.",
    picture: (
      <ul className="tour-week">
        {[["Mo", "hauptgang"], ["Di", "suppe"], ["Mi", "salat"], ["Do", ""], ["Fr", "gebaeck"]].map(([day, kind]) => (
          <li key={day}><b>{day}</b>{kind ? <RecipeImage categories={[kind]} /> : <span className="tour-free"><IconPlus size={18} /></span>}</li>
        ))}
      </ul>
    ),
  },
  {
    title: "Vorschläge durchwischen", color: categoryColor(["dessert"]),
    text: "Im Wochenplaner unter «Vorschläge»: Nach oben plant das Rezept ein, nach unten zeigt das nächste, zur Seite wechselst du den Tag. Ohne Idee? Schüttle dein Handy, dann schlägt Casserole ein Rezept vor.",
    picture: (
      <div className="tour-swipe">
        <span><IconUp size={20} /> Einplanen</span>
        <RecipeImage categories={["suppe"]} />
        <span><IconDown size={20} /> Nächstes</span>
      </div>
    ),
  },
  {
    title: "Einkaufen", color: "#2c7d52",
    text: "Aus der geplanten Woche oder aus angewählten Rezepten entsteht eine Einkaufsliste. Gleiche Zutaten sind zusammengezählt und nach Abteilung geordnet.",
    picture: (
      <ul className="tour-rows tour-list">
        <li data-done><i><IconCheck size={16} /></i><span>1 kg Kürbis</span></li>
        <li><i /><span>3 Zwiebeln</span></li>
        <li><i /><span>2 dl Rahm</span></li>
        <li><i /><span>300 g Risottoreis</span></li>
      </ul>
    ),
  },
  {
    title: "Kochbücher und Teilen", color: "#3a6ea5",
    text: "Sammle Rezepte in Kochbüchern. Teile ein Rezept, ein Kochbuch oder alles, oder mache ein PDF daraus.",
    picture: (
      <div className="tour-books">
        <div><BookCover color="#b3141d" /><BookCover color="#2c7d52" /><BookCover color="#3a6ea5" /></div>
        <p><IconShare size={22} /> Teilen <IconFile size={22} /> Als PDF</p>
      </div>
    ),
  },
  {
    title: "So findest du dich zurecht", color: "#b3141d",
    text: WIDE ? "Oben wechselst du den Bereich, «Erfassen» nimmt ein neues Rezept auf. Diese Einführung findest du jederzeit wieder im Konto."
      : "Unten wechselst du den Bereich, der Topf in der Mitte erfasst ein neues Rezept. Diese Einführung findest du jederzeit wieder im Konto.",
    picture: (
      <ul className="tour-rows">
        <Row icon={<IconBook />}>{WIDE ? "Oben rechts" : "Unten"}: Rezepte, Wochenplaner, Kochbücher, Einkaufsliste</Row>
        <Row icon={<IconShare />}>{WIDE ? "Daneben" : "Oben"}: Alle teilen, als PDF</Row>
        <Row icon={<IconUser />}>{WIDE ? "Dort auch" : "Oben rechts"}: dein Konto</Row>
      </ul>
    ),
  },
];

/** Passt sich dem Platz an. So ist auf keinem Bildschirm etwas abgeschnitten, und grosse Bildschirme sind ausgefüllt. */
function Picture({ children }: { children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const f = frame.current!;
    const n = inner.current!;
    const fit = () => {
      const s = Math.min(1.5, (f.clientWidth * 0.88) / n.offsetWidth, (f.clientHeight * 0.88) / n.offsetHeight);
      if (s > 0 && Number.isFinite(s)) n.style.scale = String(s);
    };
    const watch = new ResizeObserver(fit);
    watch.observe(f);
    watch.observe(n);
    return () => watch.disconnect();
  }, []);
  return <div ref={frame} className="tour-picture" aria-hidden="true"><div ref={inner}>{children}</div></div>;
}

function TourDialog({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const [at, setAt] = useState(0);
  useEffect(() => {
    const d = dialog.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  const go = (i: number) => {
    const t = track.current!;
    setAt(i);
    t.scrollTo({ left: i * t.clientWidth, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const last = at === SLIDES.length - 1;
  return (
    <dialog ref={dialog} className="tour" aria-label="Einführung" onCancel={(e) => {
      e.preventDefault();
      onClose();
    }} onKeyDown={(e) => {
      if (e.key === "ArrowRight" && !last) go(at + 1);
      if (e.key === "ArrowLeft" && at) go(at - 1);
    }}>
      <button type="button" className="text-btn tour-skip" onClick={onClose}>{last ? "Schliessen" : "Überspringen"}</button>
      <ul className="tour-track" ref={track} onScrollEnd={(e) => setAt(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        onScroll={(e) => {
          // Ältere iPhones melden das Ende des Wischens nicht
          if ("onscrollend" in window) return;
          const i = e.currentTarget.scrollLeft / e.currentTarget.clientWidth;
          if (Math.abs(i - Math.round(i)) < 0.02) setAt(Math.round(i));
        }}>
        {SLIDES.map((s, i) => (
          <li key={s.title} aria-hidden={i !== at} style={{ "--c": s.color } as React.CSSProperties}>
            <Picture>{s.picture}</Picture>
            <div className="tour-text">
              <h2>{s.title}</h2>
              <p>{s.text}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="visually-hidden" role="status">Seite {at + 1} von {SLIDES.length}: {SLIDES[at].title}</p>
      <div className="tour-dots" aria-hidden="true">{SLIDES.map((s, i) => <i key={s.title} data-on={i === at ? "" : undefined} />)}</div>
      <div className="tour-actions">
        <button type="button" className="btn" disabled={!at} onClick={() => go(at - 1)}>Zurück</button>
        <button type="button" className="btn primary" autoFocus onClick={() => (last ? onClose() : go(at + 1))}>{last ? "Loslegen" : "Weiter"}</button>
      </div>
    </dialog>
  );
}

/** Kommt beim ersten Start von selbst, sobald das Startbild weg ist und die Übersicht steht. Wer über eine Einladung kommt, sieht zuerst diese. */
export function Tour() {
  const { pathname, search } = useLocation();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    open = () => setShown(true);
    return () => {
      open = null;
    };
  }, []);
  useEffect(() => {
    if (pathname !== "/" || search) return;
    try {
      if (localStorage.getItem(STORE)) return;
    } catch {
      return; // ohne Speicher käme sie jedes Mal
    }
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      if (document.getElementById("start")) timer = setTimeout(wait, 150);
      else setShown(true);
    };
    wait();
    return () => clearTimeout(timer);
  }, [pathname, search]);
  return shown && (
    <TourDialog onClose={() => {
      setShown(false);
      try {
        localStorage.setItem(STORE, "gesehen");
      } catch { /* dann eben nochmals */ }
    }} />
  );
}
