import { useEffect, useRef } from "react";
import { IconClose } from "./Icons.tsx";
import { PotRow } from "./Pot.tsx";

declare global {
  interface Window {
    /** Das Startbild aus index.html */
    casseroleStart?: HTMLElement;
  }
}

/** Bildfüllend. Davor läuft das Startbild noch einmal, es blendet direkt ins Impressum über. Antippen überspringt es. */
export function Imprint({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    const film = window.casseroleStart?.cloneNode(true) as HTMLElement | undefined;
    if (film) {
      const away = () => film.remove();
      film.addEventListener("click", away);
      film.addEventListener("animationend", (e) => e.target === film && away());
      d.append(film);
    }
    return () => {
      film?.remove();
      d.close();
    };
  }, []);
  return (
    <dialog ref={ref} className="imprint" aria-label="Impressum" onCancel={(e) => {
      e.preventDefault();
      onClose();
    }}>
      <div className="imprint-inner">
        <header>
          <h2>Impressum</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Schliessen"><IconClose /></button>
        </header>
        <section>
          <PotRow />
          <p className="imprint-name">Casserole</p>
          <p>Eine private Web-App für Rezepte, Wochenplan und Einkaufsliste.</p>
        </section>
        <section>
          <h3>Verantwortlich und Kontakt</h3>
          <p>Nico Heer<br /><a href="mailto:nico.heer@gmx.ch">nico.heer@gmx.ch</a></p>
        </section>
        <section>
          <h3>Deine Daten</h3>
          <p>Konto, Rezepte und Fotos liegen bei Supabase in Zürich. Sehen können sie nur du und die Personen, mit denen du teilst. Lässt du ein Rezept einlesen, gehen Foto oder Text an Google Gemini.</p>
        </section>
        <section>
          <h3>Technik</h3>
          <p>Gehostet auf GitHub Pages, <a href="https://github.com/nicoheer/casserole" target="_blank" rel="noopener noreferrer">Quellcode</a> öffentlich. Schriften: Gabarito, Atkinson Hyperlegible Next und Caveat, SIL Open Font License.</p>
        </section>
      </div>
    </dialog>
  );
}
