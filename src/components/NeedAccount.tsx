import { endGuest } from "../lib/guest.ts";
import { Sheet } from "./ui.tsx";

/** Für alles, was über den Server läuft */
export function NeedAccountSheet({ title, children, onClose }: { title: string; children: string; onClose: () => void }) {
  return (
    <Sheet title={title} onClose={onClose}>
      <p>{children}</p>
      <p className="small muted">Deine Rezepte auf diesem Gerät kannst du nach der Anmeldung ins Konto übernehmen.</p>
      <button className="btn primary wide" onClick={endGuest}>Anmelden</button>
      <button className="btn wide" onClick={onClose}>Nicht jetzt</button>
    </Sheet>
  );
}
