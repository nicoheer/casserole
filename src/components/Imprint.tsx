import { Logo } from "./Logo.tsx";
import { Sheet } from "./ui.tsx";

export const Imprint = ({ onClose }: { onClose: () => void }) => (
  <Sheet title="Impressum" onClose={onClose}>
    <div className="imprint">
      <p className="imprint-name"><Logo size={56} /> <b>Casserole</b></p>
      <p>Eine private Web-App für Rezepte, Wochenplan und Einkaufsliste.</p>
      <h3>Verantwortlich und Kontakt</h3>
      <p><a href="https://github.com/nicoheer" target="_blank" rel="noopener noreferrer">nicoheer auf GitHub</a></p>
      <h3>Deine Daten</h3>
      <p>Konto, Rezepte und Fotos liegen bei Supabase in Zürich. Sehen können sie nur du und die Personen, mit denen du teilst.</p>
      <p>Lässt du ein Rezept einlesen, gehen das Foto oder der Text zum Erkennen an Google Gemini.</p>
      <h3>Technik</h3>
      <p>Die App läuft über GitHub Pages, der <a href="https://github.com/nicoheer/casserole" target="_blank" rel="noopener noreferrer">Quellcode</a> ist öffentlich. Schriften: Gabarito, Atkinson Hyperlegible Next und Caveat, SIL Open Font License.</p>
    </div>
  </Sheet>
);
