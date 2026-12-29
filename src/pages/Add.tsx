import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { IconCamera, IconClose, IconLink, IconPen, IconPlus } from "../components/Icons.tsx";
import { Pot } from "../components/Pot.tsx";
import { ErrorNote } from "../components/ui.tsx";
import { useObjectUrl } from "../lib/images.ts";
import { type Imported, importError, importFromPhotos, importFromUrl, setHandover } from "../lib/importer.ts";

const MAX_PHOTOS = 5;

function Thumb({ file, onRemove }: { file: Blob; onRemove: () => void }) {
  const url = useObjectUrl(file);
  return (
    <li className="thumb">
      {url && <img src={url} alt="" />}
      <button className="icon-btn" onClick={onRemove} aria-label="Bild entfernen"><IconClose size={18} /></button>
    </li>
  );
}

function Way({ icon, title, text, children }: { icon: ReactNode; title: string; text: string; children: ReactNode }) {
  return (
    <section className="way">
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
  const [busy, setBusy] = useState<"link" | "photo" | null>(null);
  const [error, setError] = useState<{ way: "link" | "photo"; text: string } | null>(null);
  const alive = useRef(true);
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const start = async (way: "link" | "photo", job: () => Promise<Imported>) => {
    setBusy(way);
    setError(null);
    try {
      const result = await job();
      if (!alive.current) return; // inzwischen weggegangen
      setHandover(result);
      navigate("/neu/pruefen");
    } catch (e) {
      console.warn(e);
      if (alive.current) setError({ way, text: importError(e) });
    } finally {
      if (alive.current) setBusy(null);
    }
  };

  // Aus einer anderen App geteilt: gleich loslegen
  const autostart = useRef(params.has("url"));
  useEffect(() => {
    if (!autostart.current) return;
    autostart.current = false;
    setParams({}, { replace: true });
    void start("link", () => importFromUrl(url));
  });

  if (busy) {
    return (
      <main className="page working" aria-live="polite">
        <Pot categories={["hauptgang"]} className="pot-simmer" />
        <h1>{busy === "link" ? "Rezept wird geholt" : "Rezept wird gelesen"}</h1>
        <p className="muted">{busy === "link" ? "Das dauert ein paar Sekunden." : "Bei Fotos dauert es bis zu einer Minute."}</p>
      </main>
    );
  }

  return (
    <main className="page narrow">
      <div className="page-head"><h1>Rezept erfassen</h1></div>

      <Way icon={<IconLink />} title="Von einer Webseite" text="Fooby, Migusto, Betty Bossi, Chefkoch und die meisten anderen Rezeptseiten.">
        <form className="inline-form" onSubmit={(e) => {
          e.preventDefault();
          void start("link", () => importFromUrl(url));
        }}>
          <input className="field" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Link einfügen" aria-label="Link zum Rezept"
            inputMode="url" autoCapitalize="off" autoCorrect="off" required />
          <button className="btn primary">Rezept holen</button>
        </form>
        <ErrorNote>{error?.way === "link" && error.text}</ErrorNote>
      </Way>

      <Way icon={<IconCamera />} title="Vom Foto" text="Kochbuch, Zeitschrift oder handgeschriebener Zettel. Mehrere Seiten gehören zum selben Rezept.">
        <input ref={picker} type="file" accept="image/*" multiple hidden onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          setPhotos((p) => [...p, ...files].slice(0, MAX_PHOTOS));
          setError(null);
          e.target.value = "";
        }} />
        {photos.length > 0 && (
          <ul className="thumbs">
            {photos.map((f, i) => <Thumb key={`${f.name}-${f.lastModified}-${i}`} file={f} onRemove={() => setPhotos((p) => p.filter((_, n) => n !== i))} />)}
            {photos.length < MAX_PHOTOS && (
              <li><button className="thumb-add" onClick={() => picker.current?.click()}><IconPlus /><span>Weitere Seite</span></button></li>
            )}
          </ul>
        )}
        {photos.length
          ? <button className="btn primary" onClick={() => start("photo", () => importFromPhotos(photos))}>Rezept lesen</button>
          : <button className="btn primary" onClick={() => picker.current?.click()}>Foto aufnehmen oder wählen</button>}
        <ErrorNote>{error?.way === "photo" && error.text}</ErrorNote>
      </Way>

      <Way icon={<IconPen />} title="Von Hand" text="Für alles, was du im Kopf hast.">
        <Link className="btn" to="/neu/pruefen" onClick={() => setHandover(null)}>Rezept schreiben</Link>
      </Way>
    </main>
  );
}
