import { useState } from "react";
import { ApkButton, hasApk } from "../components/AndroidApp.tsx";
import { ShareSheet } from "../components/ShareSheet.tsx";
import { turnShakeOn } from "../components/Planning.tsx";
import { openTour } from "../components/Tour.tsx";
import { ErrorNote, Sheet, toast, useAction } from "../components/ui.tsx";
import { clearDevice, useStore } from "../lib/store.tsx";
import { canShake, switchShake, useShakeSetting } from "../lib/shake.ts";
import { supabase } from "../lib/supabase.ts";

export function Account() {
  const { me, email, people, recipes, collectionShares, recipeShares, refresh } = useStore();
  const [sharing, setSharing] = useState(false);
  const [listing, setListing] = useState(false);
  const name = useAction();
  const leave = useAction();
  const shakes = useShakeSetting();
  const fromOthers = collectionShares.filter((s) => s.member_id === me).map((s) => s.owner_id);
  const withOthers = collectionShares.filter((s) => s.owner_id === me).map((s) => people[s.member_id] ?? "Unbekannt");
  const single = recipeShares.filter((s) => s.user_id === me)
    .flatMap((s) => recipes.find((r) => r.id === s.recipe_id) ?? []);

  const shared = fromOthers.length + single.length;
  const shareText = withOthers.length ? `${withOthers.join(", ")} ${withOthers.length === 1 ? "sieht" : "sehen"} alle deine Rezepte` : "Niemand sieht deine ganze Sammlung";

  // Alles auf einer Seite: pro Anliegen eine Zeile. Was länger werden kann, öffnet sich in einem eigenen Blatt.
  return (
    <main className="page narrow account">
      <header>
        <div>
          <h1>Konto</h1>
          <p className="small muted">{email}</p>
        </div>
        <button className="btn small-btn" onClick={async () => {
          clearDevice();
          await supabase.auth.signOut({ scope: "local" });
        }}>Abmelden</button>
      </header>

      <form onSubmit={(e) => {
        e.preventDefault();
        const display_name = String(new FormData(e.currentTarget).get("name")).trim();
        if (!display_name) return;
        void name.run(async () => {
          const { error } = await supabase.from("profiles").update({ display_name }).eq("id", me);
          if (error) throw error;
          await refresh();
          toast("Name gespeichert");
        });
      }}>
        <label htmlFor="name"><b>Name</b> <span className="small muted">So sehen dich andere</span></label>
        <span className="inline-form">
          <input key={people[me]} id="name" className="field" name="name" defaultValue={people[me]} maxLength={60} required autoComplete="given-name" />
          <button className="btn" disabled={name.busy} aria-label="Name speichern">Speichern</button>
        </span>
        <ErrorNote>{name.error}</ErrorNote>
      </form>

      <section>
        <div>
          <h2>Meine Sammlung teilen</h2>
          <p className="small muted">{shareText}</p>
        </div>
        <button className="btn small-btn" onClick={() => setSharing(true)} aria-label="Ganze Sammlung teilen">Teilen</button>
      </section>

      {shared > 0 && (
        <section>
          <div>
            <h2>Mit mir geteilt</h2>
            <p className="small muted">{[fromOthers.length && `${fromOthers.length} ${fromOthers.length === 1 ? "Sammlung" : "Sammlungen"}`, single.length && `${single.length} ${single.length === 1 ? "Rezept" : "Rezepte"}`].filter(Boolean).join(" und ")}</p>
          </div>
          <button className="btn small-btn" onClick={() => setListing(true)} aria-label="Mit mir Geteiltes ansehen">Ansehen</button>
        </section>
      )}

      {canShake && (
        <section>
          <label className="check" htmlFor="shake">
            <span><b>Schütteln</b><span className="small muted">Lost einen Hauptgang aus</span></span>
          </label>
          <input id="shake" type="checkbox" className="switch" checked={shakes} onChange={() => (shakes ? void switchShake(false) : void turnShakeOn())} />
        </section>
      )}

      {hasApk && (
        <section>
          <div>
            <h2>Android-App</h2>
            <p className="small muted">Fürs Teilen-Menü</p>
          </div>
          <ApkButton />
        </section>
      )}

      <section>
        <div>
          <h2>Einführung</h2>
          <p className="small muted">Rundgang durch alle Funktionen</p>
        </div>
        <button className="btn small-btn" onClick={openTour} aria-label="Einführung ansehen">Ansehen</button>
      </section>

      {listing && shared > 0 && (
        <Sheet title="Mit mir geteilt" onClose={() => setListing(false)}>
          <ul className="rows">
            {fromOthers.map((id) => (
              <li key={id}>
                <span>Ganze Sammlung von {people[id] ?? "Unbekannt"}</span>
                <button className="text-btn" disabled={leave.busy} onClick={() => leave.run(async () => {
                  const { error } = await supabase.from("collection_shares").delete().eq("owner_id", id).eq("member_id", me);
                  if (error) throw error;
                  await refresh();
                })}>Nicht mehr anzeigen</button>
              </li>
            ))}
            {single.map((r) => (
              <li key={r.id}>
                <span>«{r.title}» von {people[r.owner_id] ?? "Unbekannt"}</span>
                <button className="text-btn" disabled={leave.busy} onClick={() => leave.run(async () => {
                  const { error } = await supabase.from("recipe_shares").delete().eq("recipe_id", r.id).eq("user_id", me);
                  if (error) throw error;
                  await refresh();
                })}>Nicht mehr anzeigen</button>
              </li>
            ))}
          </ul>
          <ErrorNote>{leave.error}</ErrorNote>
        </Sheet>
      )}
      {sharing && <ShareSheet target={{ kind: "collection" }} onClose={() => setSharing(false)} />}
    </main>
  );
}
