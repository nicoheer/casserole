import { type ReactNode, useState } from "react";
import { androidApp } from "../lib/androidApp.ts";
import { ApkSteps } from "./AndroidApp.tsx";
import { IconShare } from "./Icons.tsx";
import { Sheet, toast } from "./ui.tsx";

// Für das iPhone gibt es noch keine gute Lösung: Dort zeigt «Rezept erfassen» diese Hilfe nicht an.
type Device = "android" | "computer";
const NAMES: Record<Device, string> = { android: "Android", computer: "Computer" };
/** Alles nach teilen= gehört zum Geteilten, siehe sharedFromSearch */
const address = () => `${location.origin}${location.pathname}#/neu?teilen=`;

function Android() {
  return (
    <>
      {!androidApp && (
        <>
          <p>Dafür braucht es die Android-App. Sie bringt Casserole ins Teilen-Menü:</p>
          <ApkSteps />
        </>
      )}
      <p>{androidApp ? "Tippe" : "Danach tippst du"} in Instagram, im Browser oder in der Galerie auf <b>Teilen</b> und {androidApp ? "wähl" : "wählst"} <b>Casserole</b>. Links, Text und bis zu 5 Bilder gehen direkt hinein.</p>
      <p className="note">Instagram gibt beim Teilen nur den Link weiter, nicht den Text. Mach vom Beitrag Screenshots und teile diese, dann liest Casserole das Rezept sofort.</p>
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

const PARTS: Record<Device, () => ReactNode> = { android: Android, computer: Computer };

/** Erklärt, wie Rezepte aus anderen Apps zu Casserole kommen */
export function ShareHelp({ onClose }: { onClose: () => void }) {
  const [device, setDevice] = useState<Device>(androidApp || /Android/.test(navigator.userAgent) ? "android" : "computer");
  const Part = PARTS[device];
  return (
    <Sheet title="Aus anderen Apps speichern" onClose={onClose}>
      <div className="stack-s share-help">
        {!androidApp && (
          <div className="chips" role="group" aria-label="Gerät">
            {(Object.keys(NAMES) as Device[]).map((d) => (
              <button key={d} type="button" className="chip" aria-pressed={d === device} onClick={() => setDevice(d)}>{NAMES[d]}</button>
            ))}
          </div>
        )}
        <Part />
      </div>
    </Sheet>
  );
}
