import { useState } from "react";
import { ShareSheet } from "../components/ShareSheet.tsx";
import { turnShakeOn } from "../components/Planning.tsx";
import { openTour } from "../components/Tour.tsx";
import { ErrorNote, toast, useAction } from "../components/ui.tsx";
import { clearDevice, useStore } from "../lib/store.tsx";
import { canShake, switchShake, useShakeSetting } from "../lib/shake.ts";
import { supabase } from "../lib/supabase.ts";

export function Account() {
  const { me, email, people, recipes, collectionShares, recipeShares, refresh } = useStore();
  const [sharing, setSharing] = useState(false);
  const name = useAction();
  const leave = useAction();
  const shakes = useShakeSetting();
  const fromOthers = collectionShares.filter((s) => s.member_id === me).map((s) => s.owner_id);
  const withOthers = collectionShares.filter((s) => s.owner_id === me).map((s) => people[s.member_id] ?? "Unbekannt");
  const single = recipeShares.filter((s) => s.user_id === me)
    .flatMap((s) => recipes.find((r) => r.id === s.recipe_id) ?? []);

  return (
    <main className="page narrow">
      <div className="page-head"><h1>Konto</h1></div>

      <section className="block">
        <h2>Meine Sammlung teilen</h2>
        <p className="muted">
          {withOthers.length ? `${withOthers.join(", ")} ${withOthers.length === 1 ? "sieht" : "sehen"} alle deine Rezepte.` : "Zurzeit sieht niemand deine ganze Sammlung."}
        </p>
        <button className="btn" onClick={() => setSharing(true)}>Ganze Sammlung teilen</button>
      </section>

      {(fromOthers.length > 0 || single.length > 0) && (
        <section className="block">
          <h2>Mit mir geteilt</h2>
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
        </section>
      )}

      <section className="block">
        <h2>Name</h2>
        <p className="muted">So sehen dich Personen, mit denen du teilst.</p>
        <form className="inline-form" onSubmit={(e) => {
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
          <input key={people[me]} className="field" name="name" defaultValue={people[me]} maxLength={60} required aria-label="Name" autoComplete="given-name" />
          <button className="btn" disabled={name.busy}>Name speichern</button>
        </form>
        <ErrorNote>{name.error}</ErrorNote>
      </section>

      {canShake && (
        <section className="block">
          <h2>Schütteln</h2>
          <label className="check">
            <input type="checkbox" checked={shakes} onChange={() => (shakes ? void switchShake(false) : void turnShakeOn())} />
            <span>Schütteln bringt einen zufälligen Hauptgang</span>
          </label>
        </section>
      )}

      <section className="block">
        <h2>Einführung</h2>
        <p className="muted">Ein Rundgang durch alles, was Casserole kann.</p>
        <button className="btn" onClick={openTour}>Einführung ansehen</button>
      </section>

      <section className="block">
        <h2>Anmeldung</h2>
        <p className="muted">{email}</p>
        <button className="btn" onClick={async () => {
          clearDevice();
          await supabase.auth.signOut({ scope: "local" });
        }}>Abmelden</button>
      </section>

      {sharing && <ShareSheet target={{ kind: "collection" }} onClose={() => setSharing(false)} />}
    </main>
  );
}
