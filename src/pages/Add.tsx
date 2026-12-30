import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { IconBack, IconCamera, IconLink, IconPen, IconPost } from "../components/Icons.tsx";
import { ImportProgress } from "../components/ImportProgress.tsx";
import { PhotoPicker } from "../components/PhotoPicker.tsx";
import { ErrorNote, Sheet } from "../components/ui.tsx";
import {
  type Imported, importError, importFromInstagram, importFromPhotos, importFromUrl, instagramUrl, setHandover, type Stage,
} from "../lib/importer.ts";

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
  const [params, setParams] = useSearchParams();
  const [url, setUrl] = useState(params.get("url") ?? "");
  const [photos, setPhotos] = useState<File[]>([]);
  const [post, setPost] = useState("");
  const [shots, setShots] = useState<File[]>([]);
  const [caption, setCaption] = useState("");
  const [hint, setHint] = useState(false);
  const [insta, setInsta] = useState(false);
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
    const link = instagramUrl(text);
    if (!link) return void start("link", (on) => importFromUrl(text, on));
    // Instagram lässt sich nicht abfragen: Dafür gibt es ein eigenes Blatt
    setPost(link);
    setUrl("");
    setError(null);
    setHint(true);
    setInsta(true);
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
          <Link className="way way-row" to="/neu/pruefen" onClick={() => setHandover(null)}>
            <IconPen /><span><b>Rezept schreiben</b><span className="small muted">Für alles, was du im Kopf hast</span></span><IconBack size={20} />
          </Link>
        </>
      )}

      {insta && (
        <Sheet title="Von Instagram" onClose={() => {
          setInsta(false);
          setHint(false);
        }}>
          <div className="stack-s" id="instagram">
            {hint ? <p className="note" role="status">{importError(new Error("instagram"))}</p>
              : <p className="muted">Mach Screenshots vom Beitrag mit dem Rezepttext oder kopier den Text hierher.</p>}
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
            <input className="field" value={post} onChange={(e) => setPost(e.target.value)} placeholder="Link zum Beitrag (freiwillig)" aria-label="Link zum Beitrag"
              inputMode="url" autoCapitalize="off" autoCorrect="off" />
            <ErrorNote>{error?.way === "insta" && error.text}</ErrorNote>
          </div>
        </Sheet>
      )}
    </main>
  );
}
