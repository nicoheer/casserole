import { type FormEvent, useEffect, useRef, useState } from "react";
import { dateText } from "../lib/format.ts";
import { downloadImage, thumbPath, useImage } from "../lib/images.ts";
import { importError } from "../lib/importer.ts";
import { useStore } from "../lib/store.tsx";
import { errorText } from "../lib/supabase.ts";
import type { Entry } from "../lib/types.ts";
import { IconClose, IconPlus } from "./Icons.tsx";
import { CropSheet } from "./CropSheet.tsx";
import { PhotoPicker, Thumb } from "./PhotoPicker.tsx";
import { ErrorNote, Sheet, toast, useAction } from "./ui.tsx";

function Photo({ path, label, onOpen }: { path: string; label: string; onOpen: () => void }) {
  const src = useImage(thumbPath(path));
  return <button type="button" className="entry-photo" onClick={onOpen} aria-label={label}>{src && <img src={src} alt="" loading="lazy" />}</button>;
}

function Viewer({ path, label, onClose }: { path: string; label: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const thumb = useImage(thumbPath(path));
  const src = useImage(path) ?? thumb;
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} className="viewer" aria-label={label} onClick={onClose} onCancel={(e) => {
      e.preventDefault();
      onClose();
    }}>
      {src && <img src={src} alt={label} />}
      <button className="icon-btn" onClick={onClose} aria-label="Schliessen"><IconClose /></button>
    </dialog>
  );
}

function EntrySheet({ recipeId, entry, onClose }: { recipeId: string; entry?: Entry; onClose: () => void }) {
  const { saveEntry } = useStore();
  const [body, setBody] = useState(entry?.body ?? "");
  const [kept, setKept] = useState(entry?.photos ?? []);
  const [added, setAdded] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nothing = !body.trim() && !kept.length && !added.length;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await saveEntry({ recipeId, entry, body: body.trim() || null, kept, added });
      onClose();
    } catch (err) {
      setError((err as Error)?.message === "image_unreadable" ? importError(err) : errorText(err));
      setBusy(false);
    }
  };
  return (
    <Sheet title={entry ? "Eintrag bearbeiten" : "Foto oder Bemerkung"} onClose={() => !busy && onClose()}>
      <form className="stack" onSubmit={submit}>
        <label>Bemerkung
          <textarea className="field note-paper" data-paper={0} rows={3} value={body} onChange={(e) => setBody(e.target.value)} maxLength={4000} placeholder="Nächstes Mal weniger Salz" />
        </label>
        <div className="stack-s entry-pick">
          {kept.length > 0 && (
            <ul className="thumbs">
              {kept.map((p) => (
                <Kept key={p} path={p} onRemove={() => setKept((l) => l.filter((x) => x !== p))} onReplace={(f) => {
                  setKept((l) => l.filter((x) => x !== p));
                  setAdded((l) => [f, ...l]);
                }} />
              ))}
            </ul>
          )}
          <PhotoPicker camera photos={added} onChange={setAdded} max={5 - kept.length} pick="Galerie" more="Weiteres Foto" />
        </div>
        <ErrorNote>{error}</ErrorNote>
        <button className="btn primary wide" disabled={busy || nothing}>{busy ? "Wird gespeichert" : "Eintrag speichern"}</button>
      </form>
    </Sheet>
  );
}

/** Schon gespeichertes Foto. Ein neuer Ausschnitt ersetzt es beim Speichern. */
function Kept({ path, onRemove, onReplace }: { path: string; onRemove: () => void; onReplace: (f: File) => void }) {
  const [photo, setPhoto] = useState<Blob | null>(null);
  return (
    <>
      <Thumb src={useImage(thumbPath(path))} onRemove={onRemove} onCrop={async () => {
        const blob = await downloadImage(path).catch(() => null);
        if (blob) setPhoto(blob);
        else toast("Das Foto lässt sich gerade nicht laden.");
      }} />
      {photo && <CropSheet photo={photo} onClose={() => setPhoto(null)} onDone={onReplace} />}
    </>
  );
}

export function Entries({ recipeId }: { recipeId: string }) {
  const { entries, me, people, deleteEntry } = useStore();
  const [editing, setEditing] = useState<Entry | "new" | null>(null);
  const [deleting, setDeleting] = useState<Entry | null>(null);
  const [view, setView] = useState<{ path: string; label: string } | null>(null);
  const { busy, error, run } = useAction();
  const list = entries.filter((e) => e.recipe_id === recipeId).sort((a, b) => b.created_at.localeCompare(a.created_at));
  // Jeder Zettel behält seine Farbe, auch wenn neue dazukommen: Gezählt wird vom ältesten her
  const colorOf = (n: number) => (list.length - 1 - n) % 4;
  return (
    <section className="entries" aria-label="Eigene Fotos und Bemerkungen">
      <div className="section-head">
        <h2>Eigene Fotos und Bemerkungen</h2>
        <button className="btn small-btn" onClick={() => setEditing("new")}><IconPlus size={18} /> Hinzufügen</button>
      </div>
      {list.length === 0 && <p className="muted">Halte fest, wie es geworden ist und was du nächstes Mal anders machst.</p>}
      <ul className="entry-list">
        {list.map((e, n) => {
          const who = e.user_id === me ? "Du" : people[e.user_id] ?? "Jemand";
          return (
            <li key={e.id} className="entry note-paper" data-paper={colorOf(n)} data-wide={(e.body?.length ?? 0) > 90 || e.photos.length > 2 ? "" : undefined}>
              {e.photos.length > 0 && (
                <div className="entry-photos">
                  {e.photos.map((p, i) => {
                    const label = `Foto ${i + 1} von ${who === "Du" ? "dir" : who}`;
                    return <Photo key={p} path={p} label={label} onOpen={() => setView({ path: p, label })} />;
                  })}
                </div>
              )}
              {e.body && <p className="entry-body">{e.body}</p>}
              <p className="entry-meta">
                <span className="entry-who">{who}, {dateText(e.created_at)}</span>
                {e.user_id === me && (
                  <>
                    <button className="text-btn" onClick={() => setEditing(e)}>Bearbeiten</button>
                    <button className="text-btn" onClick={() => setDeleting(e)}>Löschen</button>
                  </>
                )}
              </p>
            </li>
          );
        })}
      </ul>
      {editing && <EntrySheet recipeId={recipeId} entry={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {view && <Viewer {...view} onClose={() => setView(null)} />}
      {deleting && (
        <Sheet title="Eintrag löschen?" onClose={() => setDeleting(null)}>
          <p>Bemerkung und Fotos dieses Eintrags werden endgültig gelöscht.</p>
          <ErrorNote>{error}</ErrorNote>
          <button className="btn danger wide" disabled={busy} onClick={() => run(async () => {
            await deleteEntry(deleting);
            setDeleting(null);
            toast("Eintrag gelöscht");
          })}>Endgültig löschen</button>
        </Sheet>
      )}
    </section>
  );
}
