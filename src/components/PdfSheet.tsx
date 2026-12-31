import { type FormEvent, useEffect, useRef, useState } from "react";
import { printPhoto, useObjectUrl } from "../lib/images.ts";
import type { Recipe } from "../lib/types.ts";
import { androidApp, canSendFile, saveFile, sendFile } from "../lib/androidApp.ts";
import { ErrorNote, Sheet, toast } from "./ui.tsx";

const fileName = (title: string) =>
  `${title.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "Kochbuch"}.pdf`;

export function PdfSheet({ recipes, name, color, onClose }: { recipes: Recipe[]; name: string; color?: string; onClose: () => void }) {
  const [title, setTitle] = useState(name);
  const [photos, setPhotos] = useState(true);
  const [done, setDone] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ file: File; pages: number; missing: number } | null>(null);
  const url = useObjectUrl(result?.file ?? null);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setDone(0);
    let missing = 0;
    try {
      const { cookbookPdf } = await import("../lib/pdf.ts");
      const { blob, pages } = await cookbookPdf({
        title: title.trim() || name,
        recipes,
        color,
        photo: photos ? async (r, ratio) => {
          const jpeg = await printPhoto(r.image_path!, ratio);
          if (!jpeg) missing++;
          return jpeg;
        } : null,
        onProgress: (n) => {
          // Dialog geschlossen: aufhören statt im Hintergrund weiterrechnen
          if (!open.current) throw new Error("closed");
          setDone(n);
        },
      });
      setResult({ file: new File([blob], fileName(title), { type: "application/pdf" }), pages, missing });
    } catch (err) {
      if (!open.current) return;
      console.error(err);
      setError("Das PDF liess sich nicht erstellen. Prüfe die Verbindung und versuche es nochmals.");
    }
    setDone(null);
  };

  const canShare = result !== null && canSendFile(result.file);
  const share = async () => {
    try {
      await sendFile(result!.file);
    } catch (err) {
      if ((err as Error).name !== "AbortError") setError("Verschicken geht hier nicht. Speichere das PDF stattdessen.");
    }
  };

  const count = `${recipes.length} ${recipes.length === 1 ? "Rezept" : "Rezepte"}`;
  return (
    <Sheet title="Kochbuch als PDF" onClose={onClose}>
      {result ? (
        <>
          <p>Dein Kochbuch ist fertig: {count} auf {result.pages} Seiten.</p>
          {result.missing > 0 && <p className="note">{result.missing === 1 ? "Ein Foto liess" : `${result.missing} Fotos liessen`} sich nicht laden und {result.missing === 1 ? "fehlt" : "fehlen"} im PDF.</p>}
          {androidApp
            ? <button className="btn primary wide" onClick={() => saveFile(result.file).then(() => toast("In «Downloads» gespeichert"), () => setError("Das Speichern hat nicht geklappt. Versuche es nochmals."))}>PDF speichern</button>
            : <a className="btn primary wide" href={url ?? undefined} download={result.file.name}>PDF speichern</a>}
          {canShare && <button className="btn wide" onClick={share}>PDF verschicken</button>}
          <ErrorNote>{error}</ErrorNote>
        </>
      ) : (
        <form className="stack" onSubmit={create}>
          <p className="muted">{count}, von Apéro bis Dessert geordnet. A4, möglichst ein Rezept pro Seite.</p>
          <label>Titel<input className="field" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} required disabled={done !== null} /></label>
          <label className="check"><input type="checkbox" checked={photos} onChange={(e) => setPhotos(e.target.checked)} disabled={done !== null} /><span>Mit Fotos</span></label>
          <ErrorNote>{error}</ErrorNote>
          <button className="btn primary wide" disabled={done !== null}>
            {done === null ? "PDF erstellen" : `Rezept ${Math.min(done + 1, recipes.length)} von ${recipes.length}`}
          </button>
        </form>
      )}
    </Sheet>
  );
}
