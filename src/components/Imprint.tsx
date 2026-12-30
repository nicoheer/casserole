import { useEffect, useRef } from "react";
import { IconClose } from "./Icons.tsx";
import { Logo } from "./Logo.tsx";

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
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Schliessen"><IconClose /></button>
        <h2>Impressum</h2>
        <p className="imprint-name"><Logo size={56} /> Casserole</p>
        <p>Eine private Web-App für Rezepte, Wochenplan und Einkaufsliste.</p>
        <h3>Verantwortlich und Kontakt</h3>
        <p>Nico Heer<br /><a href="mailto:nico.heer@gmx.ch">nico.heer@gmx.ch</a></p>
        <h3>Deine Daten</h3>
        <p>Konto, Rezepte und Fotos liegen bei Supabase in Zürich. Sehen können sie nur du und die Personen, mit denen du teilst.</p>
        <p>Lässt du ein Rezept einlesen, gehen das Foto oder der Text zum Erkennen an Google Gemini.</p>
        <h3>Technik</h3>
        <p>Die App läuft über GitHub Pages, der <a href="https://github.com/nicoheer/casserole" target="_blank" rel="noopener noreferrer">Quellcode</a> ist öffentlich. Schriften: Gabarito, Atkinson Hyperlegible Next und Caveat, SIL Open Font License.</p>
      </div>
    </dialog>
  );
}
