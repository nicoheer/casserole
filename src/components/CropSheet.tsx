import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { type Area, fitShape, move, resize, WHOLE } from "../lib/crop.ts";
import { cropPhoto, originOf, useObjectUrl } from "../lib/images.ts";
import { toast } from "./ui.tsx";

type Handle = { x: number; y: number; name: string };
const CORNERS: Handle[] = [
  { x: -1, y: -1, name: "oben links" }, { x: 1, y: -1, name: "oben rechts" },
  { x: -1, y: 1, name: "unten links" }, { x: 1, y: 1, name: "unten rechts" },
];
const EDGES: Handle[] = [{ x: 0, y: -1, name: "oben" }, { x: 0, y: 1, name: "unten" }, { x: -1, y: 0, name: "links" }, { x: 1, y: 0, name: "rechts" }];
const KEYS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/**
 * Ausschnitt eines Fotos wählen: am Rahmen ziehen oder ihn verschieben. Wer nochmals öffnet, hat wieder das ganze Foto.
 * ratio: feste Form, Breite durch Höhe. Ohne ratio ist die Form frei.
 */
export function CropSheet({ photo, ratio, onDone, onClose }: { photo: Blob; ratio?: number; onDone: (photo: File) => void; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [{ source, area: start }] = useState(() => originOf(photo));
  const url = useObjectUrl(source);
  const [shape, setShape] = useState<number>();
  const [area, setArea] = useState<Area | null>(null);
  const [busy, setBusy] = useState(false);
  const drag = useRef<{ from: Area; x: number; y: number; handle?: Handle } | null>(null);
  useEffect(() => {
    const d = dialog.current!;
    if (!d.open) d.showModal();
    return () => d.close();
  }, []);

  const change = (from: Area, handle: Handle | undefined, dx: number, dy: number) =>
    setArea(handle ? resize(from, handle.x, handle.y, dx, dy, shape) : move(from, dx, dy));
  const grab = (handle?: Handle) => ({
    onPointerDown: (e: PointerEvent) => {
      if (!area || !e.isPrimary) return;
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { from: area, x: e.clientX, y: e.clientY, handle };
    },
    onPointerMove: (e: PointerEvent) => {
      const d = drag.current;
      if (!d || !e.isPrimary) return;
      const box = stage.current!.getBoundingClientRect();
      change(d.from, d.handle, (e.clientX - d.x) / box.width, (e.clientY - d.y) / box.height);
    },
    onPointerUp: () => { drag.current = null; },
    onPointerCancel: () => { drag.current = null; },
    onKeyDown: (e: KeyboardEvent) => {
      const k = KEYS[e.key];
      if (!k || !area) return;
      e.preventDefault();
      e.stopPropagation();
      change(area, handle, k[0] * 0.02, k[1] * 0.02);
    },
  });
  const done = async () => {
    setBusy(true);
    try {
      onDone(await cropPhoto(source, area!));
    } catch (e) {
      console.warn("Ausschnitt", e);
      toast("Der Ausschnitt hat nicht geklappt. Versuche es nochmals.");
      setBusy(false);
    }
  };
  const place = area && { left: `${area.x * 100}%`, top: `${area.y * 100}%`, width: `${area.w * 100}%`, height: `${area.h * 100}%` };

  return createPortal(
    <dialog ref={dialog} className="crop" aria-label="Ausschnitt wählen" onCancel={(e) => {
      e.preventDefault();
      if (!busy) onClose();
    }}>
      <p className="crop-title">Ziehe am Rahmen oder verschiebe ihn.</p>
      <div className="crop-area">
        {url && (
          <div ref={stage} className="crop-stage">
            <img src={url} alt="" draggable={false} onError={() => {
              toast("Dieses Bild lässt sich nicht öffnen.");
              onClose();
            }} onLoad={(e) => {
              const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
              const s = ratio && (ratio * h) / w;
              setShape(s);
              setArea(fitShape(start, s));
            }} />
            {place && (
              <>
                <div className="crop-shade"><i style={place} /></div>
                <div className="crop-frame" style={place} tabIndex={0} role="group" aria-label="Ausschnitt, mit den Pfeiltasten verschieben" {...grab()}>
                  {[...(ratio ? [] : EDGES), ...CORNERS].map((c) => (
                    <button key={c.name} type="button" className="crop-handle" data-x={c.x} data-y={c.y} aria-label={`${c.x && c.y ? "Ecke" : "Rand"} ${c.name}`} {...grab(c)} />
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </div>
      <div className="crop-bar">
        <button type="button" className="btn" disabled={busy} onClick={onClose}>Abbrechen</button>
        <button type="button" className="btn" disabled={busy || !area} onClick={() => setArea(fitShape(WHOLE, shape))}>Zurücksetzen</button>
        <button type="button" className="btn primary" disabled={busy || !area} onClick={() => void done()}>Übernehmen</button>
      </div>
    </dialog>,
    document.body,
  );
}
