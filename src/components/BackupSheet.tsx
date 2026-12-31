import { useRef, useState } from "react";
import { saveFile } from "../lib/androidApp.ts";
import { makeBackup, openBackup } from "../lib/backup.ts";
import { useStore } from "../lib/store.tsx";
import { ErrorNote, Sheet, toast, useAction } from "./ui.tsx";

const KEY = "casserole.gesichert";
export const lastBackup = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

export function BackupSheet({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const { me, people, recipes, entries, ratings, cookbooks, cookbookRecipes, restore, waiting, offline } = store;
  const [step, setStep] = useState<string | null>(null);
  const { busy, error, run } = useAction();
  const picker = useRef<HTMLInputElement>(null);

  const save = () => run(async () => {
    const created = new Date().toISOString();
    const { file, missing } = await makeBackup({
      app: "casserole", version: 1, created,
      recipes: recipes.map((r) => (r.owner_id === me ? r : { ...r, from: people[r.owner_id] ?? "Unbekannt" })),
      entries: entries.map((e) => ({ ...e, by: people[e.user_id] ?? "Unbekannt", mine: e.user_id === me })),
      ratings: ratings.filter((r) => r.user_id === me),
      cookbooks: cookbooks.map(({ id, name }) => ({ id, name })), cookbookRecipes,
    }, (n, all) => setStep(`Bild ${Math.min(n + 1, all)} von ${all}`));
    await saveFile(new File([file], `Casserole Sicherung ${created.slice(0, 10)}.zip`, { type: "application/zip" }));
    if (!missing) {
      try {
        localStorage.setItem(KEY, created);
      } catch { /* egal */ }
    }
    toast(missing ? `Gesichert, aber ${missing === 1 ? "ein Bild fehlt" : `${missing} Bilder fehlen`}. Versuche es mit gutem Empfang nochmals.` : "Sicherung gespeichert");
    if (!missing) onClose();
  }).finally(() => setStep(null));

  const load = (f: File) => run(async () => {
    const { backup, image } = await openBackup(f);
    const n = await restore(backup, image, (i) => setStep(`Rezept ${i + 1}`));
    toast(n ? `${n} ${n === 1 ? "Rezept" : "Rezepte"} wiederhergestellt` : "Es fehlt nichts, alle Rezepte sind noch da");
    onClose();
  }).finally(() => setStep(null));

  return (
    <Sheet title="Rezepte sichern" onClose={() => !busy && onClose()}>
      <p>Speichert {recipes.length === 1 ? "dein Rezept" : `alle ${recipes.length} Rezepte`} mit Bildern, Bemerkungen und Kochbüchern in eine Datei. Du kannst sie auch ohne Casserole im Browser lesen.</p>
      {waiting > 0 && <p className="note">Was noch auf die Übertragung wartet, ist ohne Bild dabei.</p>}
      <ErrorNote>{error}</ErrorNote>
      <button className="btn primary wide" disabled={busy || offline || !recipes.length} onClick={() => void save()}>{step ?? "Sicherung speichern"}</button>
      <button className="btn wide" disabled={busy || offline} onClick={() => picker.current?.click()}>Aus Sicherung wiederherstellen</button>
      <p className="small muted">Beim Wiederherstellen kommen nur eigene Rezepte zurück, die fehlen. Vorhandene bleiben, wie sie sind.</p>
      <input ref={picker} type="file" accept=".zip,application/zip" hidden data-way="backup" onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (f) void load(f);
      }} />
    </Sheet>
  );
}
