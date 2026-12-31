import { useState } from "react";
import { BackupSheet, lastBackup } from "../components/BackupSheet.tsx";
import { ApkButton, ApkUpdate, hasApk, oldApk } from "../components/AndroidApp.tsx";
import { ShareSheet } from "../components/ShareSheet.tsx";
import { turnShakeOn } from "../components/Planning.tsx";
import { openTour } from "../components/Tour.tsx";
import { ErrorNote, Sheet, toast, useAction } from "../components/ui.tsx";
import { TakeOverSheet, useLocalRecipes } from "../components/TakeOver.tsx";
import { agoText } from "../lib/format.ts";
import { endGuest, forgetGuest, guest } from "../lib/guest.ts";
import { wipeLocal } from "../lib/localBackend.ts";
import { outbox } from "../lib/outbox.ts";
import { clearDevice, useStore } from "../lib/store.tsx";
import { canShake, switchShake, useShakeSetting } from "../lib/shake.ts";
import { supabase } from "../lib/supabase.ts";

export function Account() {
  const { me, email, people, recipes, collectionShares, recipeShares, refresh, waiting } = useStore();
  const signOut = async () => {
    clearDevice();
    await outbox.forget();
    await supabase.auth.signOut({ scope: "local" });
  };
  const [sharing, setSharing] = useState(false);
  const [sheet, setSheet] = useState<"backup" | "leave" | "delete" | "takeover" | null>(null);
  const [listing, setListing] = useState(false);
  const name = useAction();
  const leave = useAction();
  const shakes = useShakeSetting();
  const saved = lastBackup();
  const [local, lookLocal] = useLocalRecipes();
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
          <h1>{guest ? "Ohne Konto" : "Konto"}</h1>
          <p className="small muted">{guest ? "Alles liegt nur auf diesem Gerät" : email}</p>
        </div>
        {guest ? <button className="btn primary small-btn" onClick={endGuest}>Anmelden</button>
          : <button className="btn small-btn" onClick={() => (waiting ? setSheet("leave") : void signOut())}>Abmelden</button>}
      </header>

      {guest ? <p className="note account-note">Gehen die Daten von Browser oder App verloren, sind auch die Rezepte weg. Mache ab und zu eine Sicherung oder melde dich an.</p> : <>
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
      </>}

      {!guest && local > 0 && (
        <section>
          <div>
            <h2>Rezepte von diesem Gerät</h2>
            <p className="small muted">{local === 1 ? "Ein Rezept" : `${local} Rezepte`} ohne Konto erfasst</p>
          </div>
          <button className="btn small-btn" onClick={() => setSheet("takeover")}>Übernehmen</button>
        </section>
      )}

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
            <span><b>Schütteln</b><span className="small muted">Schlägt ein Rezept vor</span></span>
          </label>
          <input id="shake" type="checkbox" className="switch" checked={shakes} onChange={() => (shakes ? void switchShake(false) : void turnShakeOn())} />
        </section>
      )}

      {oldApk && (
        <section>
          <div>
            <h2>Neue Android-App</h2>
            <p className="small muted">Laden, öffnen, aktualisieren</p>
          </div>
          <ApkUpdate />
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

      <section>
        <div>
          <h2>Sicherung</h2>
          <p className="small muted">{saved ? `Zuletzt ${agoText(saved)}` : "Alle Rezepte als Datei"}</p>
        </div>
        <button className="btn small-btn" onClick={() => setSheet("backup")} aria-label="Rezepte sichern">Sichern</button>
      </section>

      <p className="account-end"><button className="text-btn" onClick={() => setSheet("delete")}>{guest ? "Alles auf diesem Gerät löschen" : "Konto löschen"}</button></p>

      {sheet === "backup" && <BackupSheet onClose={() => setSheet(null)} />}
      {sheet === "takeover" && <TakeOverSheet count={local} onClose={() => {
        setSheet(null);
        lookLocal();
      }} />}
      {sheet === "delete" && <DeleteAccount onClose={() => setSheet(null)} onBackup={() => setSheet("backup")} />}
      {sheet === "leave" && (
        <Sheet title="Noch nicht alles übertragen" onClose={() => setSheet(null)}>
          <p>{waiting === 1 ? "Eine Änderung wartet" : `${waiting} Änderungen warten`} noch auf Empfang. Meldest du dich jetzt ab, {waiting === 1 ? "geht sie" : "gehen sie"} verloren.</p>
          <button className="btn primary wide" onClick={() => setSheet(null)}>Angemeldet bleiben</button>
          <button className="btn danger wide" onClick={() => void signOut()}>Trotzdem abmelden</button>
        </Sheet>
      )}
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

async function deleteLocal() {
  await wipeLocal();
  clearDevice();
  forgetGuest();
  location.hash = "";
  location.reload();
}

function DeleteAccount({ onClose, onBackup }: { onClose: () => void; onBackup: () => void }) {
  const { me, recipes, cookbooks, collectionShares, recipeShares, deleteAccount } = useStore();
  const [sure, setSure] = useState(false);
  const { busy, error, run } = useAction();
  const own = recipes.filter((r) => r.owner_id === me).length;
  const books = cookbooks.filter((c) => c.owner_id === me).length;
  const shared = collectionShares.some((s) => s.owner_id === me) || recipeShares.some((s) => s.user_id !== me);
  return (
    <Sheet title={guest ? "Alles löschen?" : "Konto löschen?"} onClose={() => !busy && onClose()}>
      <p>
        Endgültig weg sind {!guest && "dein Konto, "}{own === 1 ? "dein Rezept" : `deine ${own} Rezepte`} mit allen Bildern{books > 0 && (books === 1 ? ", dein Kochbuch" : `, deine ${books} Kochbücher`)} und
        alles, was du bewertet oder geschrieben hast.{shared && " Auch wer deine Rezepte mitbenutzt, sieht sie danach nicht mehr."} {!guest && "Rezepte anderer bleiben, wo sie sind."}
      </p>
      {own > 0 && <button className="btn wide" disabled={busy} onClick={onBackup}>Zuerst alle Rezepte sichern</button>}
      <label className="check"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /><span>Ich weiss, dass sich das nicht rückgängig machen lässt.</span></label>
      <ErrorNote>{error}</ErrorNote>
      <button className="btn danger wide" disabled={busy || !sure} onClick={() => run(guest ? deleteLocal : deleteAccount)}>{busy ? "Wird gelöscht" : guest ? "Endgültig löschen" : "Konto endgültig löschen"}</button>
    </Sheet>
  );
}
