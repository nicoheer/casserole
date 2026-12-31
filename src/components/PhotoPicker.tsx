import { type Dispatch, type SetStateAction, useRef, useState } from "react";
import { useObjectUrl } from "../lib/images.ts";
import { Camera, hasCamera } from "./Camera.tsx";
import { CropSheet } from "./CropSheet.tsx";
import { IconCamera, IconClose, IconCrop, IconImages } from "./Icons.tsx";
import { toast } from "./ui.tsx";

const MAX_PHOTOS = 5;
const keys = new WeakMap<File, number>();
let count = 0;
const keyOf = (f: File) => {
  if (!keys.has(f)) keys.set(f, ++count);
  return keys.get(f)!;
};

/** Kleines Bild mit Entfernen. Antippen öffnet den Ausschnitt. */
export function Thumb({ src, onCrop, onRemove }: { src: string | null; onCrop: () => void; onRemove: () => void }) {
  return (
    <li className="thumb">
      <button type="button" className="thumb-crop" onClick={onCrop} aria-label="Ausschnitt ändern">
        {src && <img src={src} alt="" />}
        <span><IconCrop size={16} /></span>
      </button>
      <button type="button" className="icon-btn" onClick={onRemove} aria-label="Bild entfernen"><IconClose size={18} /></button>
    </li>
  );
}

function Picked({ file, onChange, onRemove }: { file: File; onChange: (f: File) => void; onRemove: () => void }) {
  const [cropping, setCropping] = useState(false);
  return (
    <>
      <Thumb src={useObjectUrl(file)} onCrop={() => setCropping(true)} onRemove={onRemove} />
      {cropping && <CropSheet photo={file} onClose={() => setCropping(false)} onDone={onChange} />}
    </>
  );
}

/** Knopf, der die Kamera öffnet. Ohne Kamerazugriff hilft die Kamera-App des Geräts aus. */
export function CameraButton({ label, max, className, ratio, onPhotos, use = "Foto verwenden", more = "Noch ein Foto", onUse = onPhotos }: {
  label: string; max: number; className: string; ratio?: number; onPhotos: (f: File[]) => void;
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
        <Camera max={max} ratio={ratio} use={use} more={more} onDone={(files) => {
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
          {photos.map((f) => (
            <Picked key={keyOf(f)} file={f} onRemove={() => onChange((p) => p.filter((x) => x !== f))}
              onChange={(next) => onChange((p) => p.map((x) => (x === f ? next : x)))} />
          ))}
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
