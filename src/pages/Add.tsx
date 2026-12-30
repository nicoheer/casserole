import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { IconCamera, IconLink, IconPen, IconPost } from "../components/Icons.tsx";
import { ImportProgress } from "../components/ImportProgress.tsx";
import { PhotoPicker } from "../components/PhotoPicker.tsx";
import { ErrorNote } from "../components/ui.tsx";
import {
  type Imported, importError, importFromInstagram, importFromPhotos, importFromUrl, instagramUrl, setHandover, type Stage,
} from "../lib/importer.ts";

type From = "link" | "photo" | "insta";

function Way({ id, icon, title, text, children }: { id?: string; icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <section className="way" id={id}>
      <span className="way-icon">{icon}</span>
      <div className="way-body">
        <h2>{title}</h2>
        <p className="muted">{text}</p>
        {children}
      </div>
    </section>
  );
}

export function Add() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [url, setUrl] = useState(params.get("url") ?? "");
  const [photos, setPhotos] = useState<File[]>([]);
  const [post, setPost] = useState("");
  const [shots, setShots] = useState<File[]>([]);
  const [caption, setCaption] = useState("");
  const [hint, setHint] = useState(false);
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

  const start = async (way: From, job: (onStage: (s: Stage) => void) => Promise<Imported>) => {
    setBusy(way);
    setStage({ step: "prepare" });
    setError(null);
    try {
      const result = await job(setStage);
      if (!alive.current) return; // inzwischen weggegangen
      setHandover(result);
      navigate("/neu/pruefen");
    } catch (e) {
      console.warn(e);
      if (alive.current) {
        setError({ way, text: importError(e) });
        // Unter den Fotos wäre die Meldung sonst leicht zu übersehen
        setTimeout(() => document.querySelector(".error-note")?.scrollIntoView({ block: "center" }));
      }
    } finally {
      if (alive.current) setBusy(null);
    }
  };

  const fetchLink = (text: string) => {
    const insta = instagramUrl(text);
    if (!insta) return void start("link", (on) => importFromUrl(text, on));
    // Instagram-Links gehören in den Abschnitt darunter
    setPost(insta);
    setUrl("");
    setError(null);
    setHint(true);
    setTimeout(() => document.getElementById("instagram")?.scrollIntoView({ block: "start" }));
  };

  // Aus einer anderen App geteilt: gleich loslegen
  const autostart = useRef(params.has("url"));
  useEffect(() => {
    if (!autostart.current) return;
    autostart.current = false;
    setParams({}, { replace: true });
    fetchLink(url);
  });

  if (busy) {
    return <ImportProgress stage={stage} link={busy === "link"} />;
  }

  const readPost = (photos: File[] = shots) => start("insta", (on) => importFromInstagram({ photos, text: caption, link: post }, on));
  return (
    <main className="page narrow">
      <div className="page-head"><h1>Rezept erfassen</h1></div>

      <Way icon={<IconCamera />} title="Vom Foto" text="Kochbuch, Zeitschrift oder handgeschriebener Zettel. Mehrere Seiten gehören zum selben Rezept.">
        <PhotoPicker camera photos={photos} onChange={setPhotos} pick="Aus Galerie wählen" action="Rezept lesen"
          onSubmit={(all) => start("photo", (on) => importFromPhotos(all, on))} />
        <ErrorNote>{error?.way === "photo" && error.text}</ErrorNote>
      </Way>

      <Way icon={<IconLink />} title="Von einer Webseite" text="Fooby, Migusto, Betty Bossi, Chefkoch und die meisten anderen Rezeptseiten.">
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

      <Way id="instagram" icon={<IconPost />} title="Von Instagram" text="Mach Screenshots vom Beitrag mit dem Rezepttext oder kopier den Text hierher.">
        {hint && <p className="note" role="status">{importError(new Error("instagram"))}</p>}
        <input className="field" value={post} onChange={(e) => setPost(e.target.value)} placeholder="Link zum Beitrag (freiwillig)" aria-label="Link zum Beitrag"
          inputMode="url" autoCapitalize="off" autoCorrect="off" />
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
        <ErrorNote>{error?.way === "insta" && error.text}</ErrorNote>
      </Way>

      <Way icon={<IconPen />} title="Von Hand" text="Für alles, was du im Kopf hast.">
        <Link className="btn" to="/neu/pruefen" onClick={() => setHandover(null)}>Rezept schreiben</Link>
      </Way>
    </main>
  );
}
