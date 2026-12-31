import { useEffect, useState } from "react";
import { localCount, readLocal, wipeLocal } from "../lib/localBackend.ts";
import { changePlan } from "../lib/plan.ts";
import { useStore } from "../lib/store.tsx";
import { ErrorNote, Sheet, toast, useAction } from "./ui.tsx";

const ASKED = "casserole.gast.gefragt";

/** Rezepte, die jemand ohne Konto auf diesem Gerät erfasst hat. 0, solange noch nicht nachgesehen wurde. */
export function useLocalRecipes(): [number, () => void] {
  const [count, setCount] = useState(0);
  const look = () => void localCount().then(setCount);
  useEffect(look, []);
  return [count, look];
}

export function TakeOverSheet({ count, onClose }: { count: number; onClose: () => void }) {
  const { me, restore } = useStore();
  const [step, setStep] = useState(0);
  const { busy, error, run } = useAction();
  const recipes = count === 1 ? "ein Rezept" : `${count} Rezepte`;
  return (
    <Sheet title="Rezepte von diesem Gerät" onClose={() => !busy && onClose()}>
      <p>Ohne Konto hast du {recipes} erfasst. Casserole kann {count === 1 ? "es" : "sie"} mit Bildern, Bewertungen, Kochbüchern und Wochenplan in dein Konto übernehmen.</p>
      <ErrorNote>{error}</ErrorNote>
      <button className="btn primary wide" disabled={busy} onClick={() => run(async () => {
        const { backup, image, plan } = await readLocal();
        await restore(backup, image, (n) => setStep(n + 1));
        changePlan(me, (p) => ({
          ...p,
          days: Object.fromEntries([...new Set([...Object.keys(plan.days), ...Object.keys(p.days)])].map((d) => [d, [...new Set([...(p.days[d] ?? []), ...(plan.days[d] ?? [])])].slice(0, 10)])),
          recipes: { ...plan.recipes, ...p.recipes },
          extra: [...p.extra, ...plan.extra.filter((e) => !p.extra.some((x) => x.id === e.id))],
        }));
        await wipeLocal();
        toast(`${count === 1 ? "Ein Rezept" : `${count} Rezepte`} übernommen`);
        onClose();
      })}>{busy ? `Rezept ${Math.max(step, 1)} von ${count}` : "Ins Konto übernehmen"}</button>
      <button className="btn wide" disabled={busy} onClick={onClose}>Nicht jetzt</button>
    </Sheet>
  );
}

/** Fragt nach der ersten Anmeldung einmal von selbst. Danach steht es unter Konto. */
export function TakeOverOnce() {
  const [count] = useLocalRecipes();
  const [closed, setClosed] = useState(() => {
    try {
      return localStorage.getItem(ASKED) !== null;
    } catch {
      return true;
    }
  });
  if (!count || closed) return null;
  return <TakeOverSheet count={count} onClose={() => {
    setClosed(true);
    try {
      localStorage.setItem(ASKED, "1");
    } catch { /* egal */ }
  }} />;
}
