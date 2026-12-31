import { useState } from "react";
import { androidApp } from "../lib/androidApp.ts";
import { IconDown } from "./Icons.tsx";
import { Sheet } from "./ui.tsx";

const FILE = `${import.meta.env.BASE_URL}casserole.apk`;
export const iphone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
/** Nicht auf dem iPhone und nicht in der App selbst. Wer Casserole vom Browser aus auf den Startbildschirm gelegt hat, sieht den Knopf. */
export const hasApk = !androidApp && !iphone;

/** Nummer der neusten Fassung, wie versionCode in android/AndroidManifest.xml */
const NEWEST = 2;
/** In der App selbst: Es gibt eine neue Fassung zum Installieren */
export const oldApk = !!androidApp && (androidApp.version?.() ?? 1) < NEWEST;
// Fassung 1 lädt selbst nichts herunter. Eine http-Adresse gibt sie an den Browser weiter.
const forBrowser = `http://${location.host}${FILE}`;

export const ApkUpdate = () => <a className="btn primary small-btn" href={forBrowser} aria-label="Neue Fassung der Android-App herunterladen">Herunterladen</a>;

export const ApkLink = () => <a className="btn primary" href={FILE} download="Casserole.apk"><IconDown size={20} /> App herunterladen</a>;

export const ApkSteps = () => (
  <ol className="steps-s">
    <li><ApkLink /></li>
    <li>Öffne die geladene Datei <b>Casserole.apk</b> auf deinem Android-Handy.</li>
    <li>Fragt Android nach der Erlaubnis für unbekannte Apps, erlaube sie für deinen Browser und tippe auf <b>Installieren</b>.</li>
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
