import { useEffect, useRef, useState } from "react";
import type { Stage } from "../lib/importer.ts";
import { Pot } from "./Pot.tsx";

/** Anteil am Balken pro Abschnitt. Nur das Hochladen lässt sich messen, beim Lesen nähert sich der Balken dem Ende. */
const PARTS: Record<Stage["step"], { from: number; to: number; seconds: number }> = {
  prepare: { from: 0, to: 10, seconds: 1.5 },
  upload: { from: 10, to: 32, seconds: 0 },
  read: { from: 32, to: 94, seconds: 14 },
  image: { from: 94, to: 99, seconds: 2 },
};
const TEXT: Record<Stage["step"], [photo: string, link: string]> = {
  prepare: ["Foto wird vorbereitet", "Seite wird geöffnet"],
  upload: ["Foto wird hochgeladen", "Seite wird geöffnet"],
  read: ["Rezept wird gelesen", "Rezept wird gelesen"],
  image: ["Fast fertig", "Bild wird geholt"],
};

export function ImportProgress({ stage, link }: { stage: Stage; link: boolean }) {
  const [now, setNow] = useState(() => performance.now());
  const since = useRef({ step: stage.step, at: performance.now() });
  const most = useRef(0);
  if (since.current.step !== stage.step) since.current = { step: stage.step, at: performance.now() };
  useEffect(() => {
    const timer = setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(timer);
  }, []);

  const { from, to, seconds } = PARTS[stage.step];
  const waited = Math.max(0, now - since.current.at) / 1000;
  // Webseiten liefern ihre Daten meist fertig, da geht es viel schneller
  const share = stage.done ?? 1 - Math.exp(-waited / (link && stage.step === "read" ? seconds / 4 : seconds || 1));
  most.current = Math.max(most.current, from + (to - from) * Math.min(1, share));
  const percent = Math.round(most.current);
  const slow = stage.step === "read" && waited > (link ? 12 : 30);

  return (
    <main className="page working">
      <Pot categories={["hauptgang"]} className="pot-simmer" />
      <h1 aria-live="polite">{TEXT[stage.step][link ? 1 : 0]}</h1>
      <div className="progress" role="progressbar" aria-label="Fortschritt" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
        <span style={{ transform: `scaleX(${most.current / 100})` }} />
      </div>
      <p className="muted" aria-live="polite">
        {slow ? "Es dauert gerade etwas länger. Casserole versucht es weiter." : link ? "Das dauert ein paar Sekunden." : "Das dauert meist unter einer halben Minute."}
      </p>
    </main>
  );
}
