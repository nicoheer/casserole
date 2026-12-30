import { type Dispatch, type SetStateAction, useRef, useState } from "react";
import { useObjectUrl } from "../lib/images.ts";
import { Camera, hasCamera } from "./Camera.tsx";
import { IconCamera, IconClose, IconImages } from "./Icons.tsx";
import { toast } from "./ui.tsx";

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

/** Knopf, der die Kamera öffnet. Ohne Kamerazugriff hilft die Kamera-App des Geräts aus. */
export function CameraButton({ label, max, className, onPhotos, use = "Foto verwenden", more = "Noch ein Foto", onUse = onPhotos }: {
  label: string; max: number; className: string; onPhotos: (f: File[]) => void;
  /** Beschriftung und Wirkung des Hauptknopfs nach dem Auslösen */
  use?: string; more?: string; onUse?: (f: File[]) => void;
}) {
  const native = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <input ref={native} type="file" accept="image/*" capture="environment" hidden data-way="camera" onChange={(e) => {
        const files = [...(e.target.files ?? [])]; // sofort kopieren: Das Zurücksetzen des Felds leert die Liste
        e.target.value = "";
        onPhotos(files);
      }} />
      <button type="button" className={className} onClick={() => (hasCamera() ? setOpen(true) : native.current?.click())}>
        <IconCamera size={20} /> {label}
      </button>
      {open && (
        <Camera max={max} use={use} more={more} onDone={(files) => {
          setOpen(false);
          onUse(files);
        }} onClose={(files) => {
          setOpen(false);
          if (files.length) onPhotos(files);
        }} onFail={() => {
          setOpen(false);
          toast("Kein Zugriff auf die Kamera. Erlaube ihn in den Einstellungen des Browsers.");
          native.current?.click();
        }} />
      )}
    </>
  );
}

/** Bilder sammeln: mit der Kamera oder aus der Galerie */
export function PhotoPicker({ photos, onChange, camera, pick, more = "Weitere Seite", max = MAX_PHOTOS, action, onSubmit }: {
  photos: File[]; onChange: Dispatch<SetStateAction<File[]>>; camera?: boolean; pick: string; more?: string; max?: number;
  action?: string; onSubmit?: (photos: File[]) => void;
}) {
  const gallery = useRef<HTMLInputElement>(null);
  const add = (files: File[]) => onChange((p) => [...p, ...files].slice(0, max));
  const some = photos.length > 0;
  const quiet = some ? "btn small-btn" : "btn";
  return (
    <>
      <input ref={gallery} type="file" accept="image/*" multiple hidden data-way={camera ? "gallery" : "screenshots"} onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = "";
        add(files);
      }} />
      {some && (
        <ul className="thumbs">
          {photos.map((f, i) => <Thumb key={`${f.name}-${f.lastModified}-${i}`} file={f} onRemove={() => onChange((p) => p.filter((_, n) => n !== i))} />)}
        </ul>
      )}
      {photos.length < max && (
        <div className="photo-actions">
          {camera && <CameraButton label={some ? more : "Foto aufnehmen"} max={max - photos.length} className={`${quiet}${some || !action ? "" : " primary"}`}
            onPhotos={add} {...(action && onSubmit ? {
              use: action, more: "Weitere Seite", onUse: (files: File[]) => {
                const all = [...photos, ...files].slice(0, max);
                onChange(all);
                onSubmit(all);
              },
            } : {})} />}
          <button type="button" className={quiet} onClick={() => gallery.current?.click()}><IconImages size={20} /> {pick}</button>
        </div>
      )}
      {some && action && <button type="button" className="btn primary" onClick={() => onSubmit?.(photos)}>{action}</button>}
    </>
  );
}
