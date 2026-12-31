import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { IconBack, IconCamera, IconLink, IconPen, IconPost, IconShare } from "../components/Icons.tsx";
import { ImportProgress } from "../components/ImportProgress.tsx";
import { PhotoPicker } from "../components/PhotoPicker.tsx";
import { iphone } from "../components/AndroidApp.tsx";
import { ShareHelp } from "../components/ShareHelp.tsx";
import { ErrorNote, Sheet, toast } from "../components/ui.tsx";
import {
  type Imported, importError, importFromInstagram, importFromPhotos, importFromText, importFromUrl, setHandover, type Stage,
} from "../lib/importer.ts";
import { androidApp } from "../lib/androidApp.ts";
import { endGuest, guest } from "../lib/guest.ts";
import { instagramUrl } from "../lib/links.ts";
import { BLANK } from "./RecipeForm.tsx";
import { type Shared, sharedFromSearch, sortShared, takeShared } from "../lib/shared.ts";

type From = "link" | "photo" | "insta";

function Way({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="way">
      <h2>{icon} {title}</h2>
      {children}
    </section>
  );
}

export function Add() {
  const navigate = useNavigate();
  const { search, key } = useLocation();
  const [, setParams] = useSearchParams();
  const [url, setUrl] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [post, setPost] = useState("");
  const [shots, setShots] = useState<File[]>([]);
  const [caption, setCaption] = useState("");
  const [hint, setHint] = useState(false);
  const [insta, setInsta] = useState(false);
  const [help, setHelp] = useState(false);
  const [busy, setBusy] = useState<From | null>(null);
  const [stage, setStage] = useState<Stage>({ step: "prepare" });
  const [error, setError] = useState<{ way: From; text: string } | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const shared = useRef(false);
  const run = useRef(0); // Wird während des Lesens nochmals etwas geteilt, gilt nur das Letzte
  const start = async (way: From, job: (onStage: (s: Stage) => void) => Promise<Imported>) => {
    const mine = ++run.current;
    const current = () => alive.current && run.current === mine;
    setBusy(way);
    setStage({ step: "prepare" });
    setError(null);
    try {
      const result = await job((s) => current() && setStage(s));
      if (!current()) return; // inzwischen weggegangen
      setHandover({ ...result, shared: shared.current });
      navigate("/neu/pruefen");
    } catch (e) {
      console.warn(e);
      if (current()) {
        setError({ way, text: importError(e) });
        // Unter den Fotos wäre die Meldung sonst leicht zu übersehen
        setTimeout(() => document.querySelector(".error-note")?.scrollIntoView({ block: "center" }));
      }
    } finally {
      if (current()) setBusy(null);
    }
  };

  const fetchLink = (text: string) => {
    const link = instagramUrl(text);
    if (!link) return void start("link", (on) => importFromUrl(text, on));
    // Instagram lässt sich nicht abfragen: Dafür gibt es ein eigenes Blatt
    setPost(link);
    setUrl("");
    setError(null);
    setHint(true);
    setInsta(true);
  };

  const receive = ({ text: all, photos: sent }: Shared, marked = false) => {
    shared.current = true;
    const text = all.slice(0, 20000);
    const { way, link } = sortShared(text, marked);
    if (guest) {
      // Lesen kann es nur der Server. Was da ist, kommt ins Formular.
      setHandover({ fields: { ...BLANK, source_url: link || null, notes: way === "text" ? text : null, source_type: "link" }, image: sent[0] ?? null, shared: true });
      toast("Automatisch lesen geht nur mit Konto. Schreibe Zutaten und Schritte selbst dazu.");
      return void navigate("/neu/pruefen", { replace: true });
    }
    if (sent.length) {
      // Gelingt das Lesen nicht, sind die Bilder noch da
      if (instagramUrl(link)) return void start("photo", (on) => importFromInstagram({ photos: sent, text: "", link }, on));
      setPhotos(sent);
      return void start("photo", (on) => importFromPhotos(sent, on));
    }
    if (way === "text") {
      return void start("link", (on) => (instagramUrl(link) ? importFromInstagram({ photos: [], text, link }, on) : importFromText(text, link, on)));
    }
    if (way === "none") return setError({ way: "link", text: "Es ist nichts angekommen. Teile einen Link, Text oder Bilder." });
    setUrl(link);
    fetchLink(link);
  };

  // Aus einer anderen App geteilt: gleich loslegen. Kommt nochmals etwas, während die Seite offen ist, zählt das Neue.
  const seen = useRef<string>(undefined);
  useEffect(() => {
    if (seen.current === key) return;
    seen.current = key;
    const text = sharedFromSearch(search);
    if (text === null && !/[?&]geteilt/.test(search)) return;
    setParams({}, { replace: true });
    if (text !== null) return receive({ text, photos: [] }, search.startsWith("?markiert"));
    takeShared().catch(() => null).then((s) => alive.current && receive(s ?? { text: "", photos: [] }));
  });

  if (busy) {
    return <ImportProgress stage={stage} link={busy === "link"} />;
  }

  const write = (
    <Link className="way way-row" to="/neu/pruefen" onClick={() => setHandover(null)}>
      <IconPen /><span><b>Rezept schreiben</b><span className="small muted">Für alles, was du im Kopf hast</span></span><IconBack size={20} />
    </Link>
  );
  if (guest) {
    return (
      <main className="page narrow add">
        <h1>Rezept erfassen</h1>
        {write}
        <div className="note need-account">
          <p><b>Mit Konto liest Casserole Rezepte selbst:</b> vom Foto, von Webseiten, von Instagram und aus anderen Apps.</p>
          <button className="btn small-btn" onClick={endGuest}>Anmelden</button>
        </div>
      </main>
    );
  }

  const readPost = (photos: File[] = shots) => start("insta", (on) => importFromInstagram({ photos, text: caption, link: post }, on));
  return (
    <main className="page narrow add">
      <h1>Rezept erfassen</h1>

      <Way icon={<IconCamera />} title="Vom Foto">
        <p className="small muted">Aus dem Kochbuch, der Zeitschrift oder vom Zettel, auch mehrere Seiten.</p>
        <PhotoPicker camera photos={photos} onChange={setPhotos} pick="Galerie" action="Rezept lesen"
          onSubmit={(all) => start("photo", (on) => importFromPhotos(all, on))} />
        <ErrorNote>{error?.way === "photo" && error.text}</ErrorNote>
      </Way>

      {/* Sind Fotos gewählt, geht es nur noch um sie */}
      {!photos.length && (
        <>
          <Way icon={<IconLink />} title="Von einer Webseite">
            <form className="inline-form" onSubmit={(e) => {
              e.preventDefault();
              fetchLink(url);
            }}>
              <input className="field" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Link einfügen" aria-label="Link zum Rezept"
                inputMode="url" autoCapitalize="off" autoCorrect="off" required />
              <button className="btn primary">Rezept holen</button>
            </form>
            <ErrorNote>{error?.way === "link" && error.text}</ErrorNote>
          </Way>
          <button type="button" className="way way-row" onClick={() => setInsta(true)}>
            <IconPost /><span><b>Von Instagram</b><span className="small muted">Mit Screenshots oder dem Text</span></span><IconBack size={20} />
          </button>
          {!iphone && (
            <button type="button" className="way way-row" onClick={() => setHelp(true)}>
              <IconShare /><span><b>Aus anderen Apps</b><span className="small muted">{androidApp ? "Über «Teilen» direkt hierher" : "Mit der Android-App oder am Computer"}</span></span><IconBack size={20} />
            </button>
          )}
          {write}
        </>
      )}

      {help && <ShareHelp onClose={() => setHelp(false)} />}
      {insta && (
        <Sheet title="Von Instagram" onClose={() => {
          setInsta(false);
          setHint(false);
        }}>
          <div className="stack-s" id="instagram">
            {hint ? <p className="note" role="status">{importError(new Error("instagram"))}</p>
              : <p className="muted">Mache Screenshots vom Beitrag mit dem Rezepttext oder kopiere den Text hierher.</p>}
            <PhotoPicker photos={shots} onChange={setShots} pick="Screenshots wählen" action="Rezept lesen" onSubmit={readPost} />
            {!shots.length && (
              <form className="caption-form" onSubmit={(e) => {
                e.preventDefault();
                void readPost();
              }}>
                <textarea className="field" rows={3} value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={20000}
                  placeholder="Oder Text des Beitrags einfügen" aria-label="Text des Beitrags" />
                {caption.trim() && <button className="btn primary">Rezept lesen</button>}
              </form>
            )}
            <input className="field" value={post} onChange={(e) => setPost(e.target.value)} placeholder="Link zum Beitrag (optional)" aria-label="Link zum Beitrag"
              inputMode="url" autoCapitalize="off" autoCorrect="off" />
            <ErrorNote>{error?.way === "insta" && error.text}</ErrorNote>
          </div>
        </Sheet>
      )}
    </main>
  );
}
