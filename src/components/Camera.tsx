import { useEffect, useRef, useState } from "react";
import { IconClose } from "./Icons.tsx";

export const hasCamera = () => Boolean(navigator.mediaDevices?.getUserMedia);

/** Kamera in der App: ein oder mehrere Fotos hintereinander aufnehmen */
export function Camera({ max, onDone, onFail }: { max: number; onDone: (photos: File[]) => void; onFail: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const fail = useRef(onFail);
  fail.current = onFail;
  const [ready, setReady] = useState(false);
  const [shots, setShots] = useState<File[]>([]);
  const [flash, setFlash] = useState(0);
  const busy = useRef(false);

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

  const shoot = () => {
    const v = video.current!;
    if (busy.current || !v.videoWidth || shots.length >= max) return;
    busy.current = true;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    canvas.getContext("2d")!.drawImage(v, 0, 0);
    setFlash((n) => n + 1);
    canvas.toBlob((b) => {
      busy.current = false;
      if (!b) return;
      const file = new File([b], `foto-${Date.now()}.jpg`, { type: "image/jpeg" });
      if (max === 1) onDone([file]);
      else setShots((l) => [...l, file]);
    }, "image/jpeg", 0.92);
  };

  return (
    <dialog ref={dialog} className="camera" aria-label="Kamera" onCancel={(e) => {
      e.preventDefault();
      onDone(shots);
    }}>
      <video ref={video} playsInline muted autoPlay onLoadedMetadata={() => setReady(true)} />
      {flash > 0 && <span key={flash} className="camera-flash" />}
      <button type="button" className="icon-btn camera-close" onClick={() => onDone([])} aria-label="Kamera schliessen"><IconClose /></button>
      <div className="camera-bar">
        <span className="camera-count" role="status">{shots.length ? `${shots.length} ${shots.length === 1 ? "Foto" : "Fotos"}` : ""}</span>
        <button type="button" className="shutter" onClick={shoot} disabled={!ready || shots.length >= max} aria-label="Auslösen" />
        <span>{shots.length > 0 && <button type="button" className="btn primary" onClick={() => onDone(shots)}>Fertig</button>}</span>
      </div>
    </dialog>
  );
}
