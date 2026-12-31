import { useEffect, useRef, useState } from "react";
import { CropSheet } from "./CropSheet.tsx";
import { IconClose } from "./Icons.tsx";
import { toast } from "./ui.tsx";

export const hasCamera = () => Boolean(navigator.mediaDevices?.getUserMedia);

/** Mehr braucht es zum Lesen nicht, und ältere Handys kämen mit der vollen Auflösung an ihre Grenze */
const MAX_EDGE = 2600;

/**
 * Kamera in der App. Nach dem Auslösen bleibt das Foto stehen: verwenden, nochmals oder eine weitere Seite.
 * Schliessen behält, was schon aufgenommen ist.
 */
export function Camera({ max, use, more, ratio, onDone, onClose, onFail }: {
  max: number; use: string; more: string; ratio?: number; onDone: (photos: File[]) => void; onClose: (photos: File[]) => void; onFail: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const still = useRef<HTMLCanvasElement>(null);
  const fail = useRef(onFail);
  fail.current = onFail;
  const [ready, setReady] = useState(false);
  const [shots, setShots] = useState<File[]>([]);
  const [showing, setShowing] = useState(false);
  /** Das stehende Foto liegt in der Liste. Bis dahin sind die Knöpfe kurz gesperrt. */
  const [saved, setSaved] = useState(false);
  const [cropping, setCropping] = useState(false);
  /** Zählt mit, damit ein spät fertiges Bild nach "Nochmals" nicht doch noch dazukommt */
  const turn = useRef(0);

  useEffect(() => {
    const d = dialog.current!;
    if (!d.open) d.showModal();
    let stream: MediaStream | null = null;
    let gone = false;
    navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" }, width: { ideal: 3840 }, height: { ideal: 2160 } },
    }).then((s) => {
      if (gone) return s.getTracks().forEach((t) => t.stop());
      stream = s;
      video.current!.srcObject = s;
      void video.current!.play().catch(() => {});
    }).catch((e) => {
      console.warn("Kamera", e);
      if (!gone) fail.current();
    });
    return () => {
      gone = true;
      stream?.getTracks().forEach((t) => t.stop());
      d.close();
    };
  }, []);

  const failed = (e?: unknown) => {
    console.warn("Foto", e);
    setShowing(false);
    toast("Das Foto hat nicht geklappt. Versuche es nochmals.");
  };

  const shoot = () => {
    const v = video.current!;
    const c = still.current!;
    if (showing || !v.videoWidth || shots.length >= max) return;
    const mine = ++turn.current;
    try {
      const scale = Math.min(1, MAX_EDGE / Math.max(v.videoWidth, v.videoHeight));
      c.width = Math.round(v.videoWidth * scale);
      c.height = Math.round(v.videoHeight * scale);
      c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
      setShowing(true);
      c.toBlob((b) => {
        if (mine !== turn.current) return;
        if (!b) return failed("leer");
        setShots((l) => [...l, new File([b], `foto-${Date.now()}.jpg`, { type: "image/jpeg" })]);
        setSaved(true);
      }, "image/jpeg", 0.9);
    } catch (e) {
      failed(e);
    }
  };
  const crop = async (photo: File) => {
    setCropping(false);
    setShots((l) => [...l.slice(0, -1), photo]);
    const c = still.current!;
    try {
      const bmp = await createImageBitmap(photo, { imageOrientation: "from-image" });
      c.width = bmp.width;
      c.height = bmp.height;
      c.getContext("2d")!.drawImage(bmp, 0, 0);
      bmp.close();
    } catch (e) {
      failed(e);
    }
  };
  const live = () => {
    turn.current++;
    setShowing(false);
    setSaved(false);
    void video.current!.play().catch(() => {});
  };
  const again = () => {
    if (saved) setShots((l) => l.slice(0, -1));
    live();
  };

  return (
    <dialog ref={dialog} className="camera" aria-label="Kamera" onCancel={(e) => {
      e.preventDefault();
      onClose(shots);
    }}>
      <video ref={video} playsInline muted autoPlay onLoadedMetadata={() => setReady(true)} onPlaying={() => setReady(true)} />
      <canvas ref={still} hidden={!showing} />
      {showing && <span className="camera-flash" />}
      <button type="button" className="icon-btn camera-close" onClick={() => onClose(shots)} aria-label="Kamera schliessen"><IconClose /></button>
      {showing ? (
        <div className="camera-bar camera-check">
          <p role="status">{shots.length > 1 ? `${shots.length} Fotos. ` : ""}Ist alles scharf und lesbar?</p>
          <button type="button" className="btn primary" disabled={!saved} onClick={() => onDone(shots)}>{use}</button>
          <button type="button" className="btn" onClick={again}>Nochmals</button>
          <button type="button" className="btn" disabled={!saved} onClick={() => setCropping(true)}>Ausschnitt</button>
          {max > 1 && <button type="button" className="btn" disabled={!saved || shots.length >= max} onClick={live}>{more}</button>}
        </div>
      ) : (
        <div className="camera-bar">
          <span className="camera-count" role="status">{shots.length ? `${shots.length} ${shots.length === 1 ? "Foto" : "Fotos"}` : ""}</span>
          <button type="button" className="shutter" onClick={shoot} disabled={!ready || shots.length >= max} aria-label="Auslösen" />
          <span>{shots.length > 0 && <button type="button" className="btn primary" onClick={() => onDone(shots)}>{use}</button>}</span>
        </div>
      )}
      {cropping && shots.length > 0 && <CropSheet photo={shots.at(-1)!} ratio={ratio} onClose={() => setCropping(false)} onDone={(f) => void crop(f)} />}
    </dialog>
  );
}
