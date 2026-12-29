import { type Dispatch, type SetStateAction, useRef } from "react";
import { useObjectUrl } from "../lib/images.ts";
import { IconCamera, IconClose, IconImages } from "./Icons.tsx";

const MAX_PHOTOS = 5;

function Thumb({ file, onRemove }: { file: Blob; onRemove: () => void }) {
  const url = useObjectUrl(file);
  return (
    <li className="thumb">
      {url && <img src={url} alt="" />}
      <button type="button" className="icon-btn" onClick={onRemove} aria-label="Bild entfernen"><IconClose size={18} /></button>
    </li>
  );
}

/** Bilder sammeln: direkt mit der Kamera (nur auf Handy und Tablet) oder aus der Galerie */
export function PhotoPicker({ photos, onChange, camera, pick, action, onSubmit }: {
  photos: File[]; onChange: Dispatch<SetStateAction<File[]>>; camera?: boolean; pick: string; action: string; onSubmit: () => void;
}) {
  const shoot = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const add = (list: FileList | null) => {
    const files = [...(list ?? [])]; // sofort kopieren: Das Zurücksetzen des Felds leert die Liste
    onChange((p) => [...p, ...files].slice(0, MAX_PHOTOS));
  };
  const some = photos.length > 0;
  const quiet = some ? "btn small-btn" : "btn";
  return (
    <>
      {camera && (
        <input ref={shoot} type="file" accept="image/*" capture="environment" hidden data-way="camera" onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }} />
      )}
      <input ref={gallery} type="file" accept="image/*" multiple hidden data-way={camera ? "gallery" : "screenshots"} onChange={(e) => {
        add(e.target.files);
        e.target.value = "";
      }} />
      {some && (
        <ul className="thumbs">
          {photos.map((f, i) => <Thumb key={`${f.name}-${f.lastModified}-${i}`} file={f} onRemove={() => onChange((p) => p.filter((_, n) => n !== i))} />)}
        </ul>
      )}
      {photos.length < MAX_PHOTOS && (
        <div className="photo-actions">
          {camera && (
            <button type="button" className={`${quiet} touch-only${some ? "" : " primary"}`} onClick={() => shoot.current?.click()}>
              <IconCamera size={20} /> {some ? "Weitere Seite" : "Foto aufnehmen"}
            </button>
          )}
          <button type="button" className={quiet} onClick={() => gallery.current?.click()}><IconImages size={20} /> {pick}</button>
        </div>
      )}
      {some && <button type="button" className="btn primary" onClick={onSubmit}>{action}</button>}
    </>
  );
}
