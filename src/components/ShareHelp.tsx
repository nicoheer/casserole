import { type ReactNode, useState, useSyncExternalStore } from "react";
import { installPrompt } from "../lib/install.ts";
import { ApkSteps, hasApk } from "./AndroidApp.tsx";
import { IconShare } from "./Icons.tsx";
import { Sheet, toast } from "./ui.tsx";

type Device = "iphone" | "android" | "computer";
const NAMES: Record<Device, string> = { iphone: "iPhone", android: "Android", computer: "Computer" };
const here = (): Device =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) ? "iphone"
    : /Android/.test(navigator.userAgent) ? "android" : "computer";
const installed = () => matchMedia("(display-mode: standalone)").matches;
/** Alles nach teilen= gehört zum Geteilten, siehe sharedFromSearch */
const address = () => `${location.origin}${location.pathname}#/neu?teilen=`;

function Iphone() {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(address());
      toast("Adresse kopiert");
    } catch {
      toast("Kopieren ist hier nicht möglich");
    }
  };
  return (
    <>
      <p>So richtest du es einmal ein:</p>
      <ol className="steps-s">
        <li><button type="button" className="btn small-btn" onClick={copy}>Adresse kopieren</button></li>
        <li>Öffne die App <b>Kurzbefehle</b>, tippe auf <b>+</b> und füg die Aktion <b>URL öffnen</b> hinzu.</li>
        <li>Füg die Adresse bei «URL» ein. Wähl gleich dahinter, ohne Abstand, die Variable <b>Kurzbefehleingabe</b>.</li>
        <li>Nenn den Kurzbefehl <b>Casserole</b> und schalt in den Details (<b>i</b>) <b>Im Share-Sheet anzeigen</b> ein.</li>
      </ol>
      <p>Danach steht Casserole überall unter «Teilen», in Instagram unter «Teilen über …».</p>
      <p className="small muted">Der Kurzbefehl öffnet Casserole in Safari. Melde dich dort einmal an. Das Rezept ist danach auch in der App.</p>
    </>
  );
}

function Android() {
  const prompt = useSyncExternalStore(installPrompt.subscribe, installPrompt.get);
  if (hasApk) {
    return (
      <>
        <ApkSteps />
        <p>Danach tippst du in Instagram, im Browser oder in der Galerie auf <b>Teilen</b> und wählst <b>Casserole</b>. Links, Text und bis zu 5 Bilder gehen direkt hinein.</p>
      </>
    );
  }
  return (
    <>
      <ol className="steps-s">
        <li>{installed() ? "Casserole ist auf deinem Handy installiert."
          : prompt ? <button type="button" className="btn small-btn" onClick={() => void installPrompt.show()}>Casserole installieren</button>
          : <>Öffne Casserole in Chrome, tippe auf <b>⋮</b> und <b>Zum Startbildschirm hinzufügen</b>, dann <b>Installieren</b>.</>}</li>
        <li>Tippe in Instagram, im Browser oder in der Galerie auf <b>Teilen</b> und wähl <b>Casserole</b>.</li>
      </ol>
      <p className="small muted">Links, Text und bis zu 5 Bilder gehen direkt hinein.</p>
    </>
  );
}

function Computer() {
  // Die Adresse steht erst nach dem Zeichnen da: React lässt javascript: im Quelltext nicht zu
  const code = `javascript:(()=>{const s=String(getSelection()).trim();window.open(${JSON.stringify(address())}.replace("?teilen",s.length>40?"?markiert&teilen":"?teilen")+encodeURIComponent(s.length>40?s+"\\n"+location.href:location.href))})()`;
  return (
    <>
      <p>Zieh diesen Knopf in die Lesezeichenleiste deines Browsers:</p>
      <p><a className="btn" draggable ref={(a) => a?.setAttribute("href", code)} onClick={(e) => {
        e.preventDefault();
        toast("Zieh den Knopf in die Lesezeichenleiste");
      }}><IconShare size={18} /> In Casserole speichern</a></p>
      <p>Klick ihn an, wenn du auf einer Seite mit einem Rezept bist. Hast du dort Text markiert, liest Casserole das Rezept aus diesem Text. So geht es auch auf instagram.com.</p>
    </>
  );
}

const PARTS: Record<Device, () => ReactNode> = { iphone: Iphone, android: Android, computer: Computer };

/** Erklärt, wie Casserole ins Teilen-Menü anderer Apps kommt */
export function ShareHelp({ onClose }: { onClose: () => void }) {
  const [device, setDevice] = useState(here);
  const Part = PARTS[device];
  return (
    <Sheet title="Aus anderen Apps speichern" onClose={onClose}>
      <div className="stack-s share-help">
        <div className="chips" role="group" aria-label="Gerät">
          {(Object.keys(NAMES) as Device[]).map((d) => (
            <button key={d} type="button" className="chip" aria-pressed={d === device} onClick={() => setDevice(d)}>{NAMES[d]}</button>
          ))}
        </div>
        <Part />
        {device !== "computer" && <p className="note">Instagram gibt beim Teilen nur den Link weiter, nicht den Text. {device === "android"
          ? "Mach vom Beitrag Screenshots und teile diese, dann liest Casserole das Rezept sofort."
          : "Casserole fragt darum nach Screenshots vom Beitrag oder nach dem Text."}</p>}
      </div>
    </Sheet>
  );
}
