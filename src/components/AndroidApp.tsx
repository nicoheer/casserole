import { useState } from "react";
import { androidApp } from "../lib/androidApp.ts";
import { IconDown } from "./Icons.tsx";
import { Sheet } from "./ui.tsx";

const FILE = `${import.meta.env.BASE_URL}casserole.apk`;
const installed = matchMedia("(display-mode: standalone)").matches;
const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
/** Nur wo es etwas bringt: nicht auf dem iPhone und nicht in der App selbst */
/** Erst nach bestandener Prüfung auf dem simulierten Handy */
const READY = false;
export const hasApk = READY && !androidApp && !installed && !iphone;

export const ApkLink = () => <a className="btn primary" href={FILE} download="Casserole.apk"><IconDown size={20} /> App herunterladen</a>;

export const ApkSteps = () => (
  <ol className="steps-s">
    <li><ApkLink /></li>
    <li>Öffne die geladene Datei <b>Casserole.apk</b> auf deinem Android-Handy.</li>
    <li>Fragt Android nach der Erlaubnis für unbekannte Apps, erlaub sie für deinen Browser und tippe auf <b>Installieren</b>.</li>
    <li>Öffne Casserole einmal und melde dich an.</li>
  </ol>
);

/** Knopf, der erklärt, wie man die Android-App installiert */
export function ApkButton({ className = "btn small-btn", label = "Herunterladen" }: { className?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} aria-label="Android-App herunterladen">{label}</button>
      {open && (
        <Sheet title="Casserole für Android" onClose={() => setOpen(false)}>
          <div className="stack-s">
            <p>Mit der App steht Casserole im Teilen-Menü von Instagram, Browser und Galerie.</p>
            <ApkSteps />
            <p className="small muted">Die App kommt nicht aus dem Play Store, darum warnt Android vor der Installation. Ein altes Casserole-Symbol kannst du danach entfernen.</p>
          </div>
        </Sheet>
      )}
    </>
  );
}
