import { type FormEvent, useEffect, useState } from "react";
import { ApkButton, hasApk } from "../components/AndroidApp.tsx";
import { useLocalRecipes } from "../components/TakeOver.tsx";
import { ErrorNote, useAction } from "../components/ui.tsx";
import { PotRow } from "../components/Pot.tsx";
import { startGuest } from "../lib/guest.ts";
import { inviteInHash, rememberedInvite, splitTokens } from "../lib/invite.ts";
import { setStaysSignedIn, staysSignedIn } from "../lib/stay.ts";
import { appUrl, supabase } from "../lib/supabase.ts";

type Mode = "in" | "up" | "reset";

export function Auth() {
  const [invite] = useState(rememberedInvite);
  const token = invite && splitTokens(invite)[0];
  const invited = token !== null;
  const [local] = useLocalRecipes();
  /** Neue Konten gehen nur mit Einladung. null: noch nicht geprüft oder keine Verbindung */
  const [open, setOpen] = useState<boolean | null>(null);
  const [mode, setMode] = useState<Mode>(inviteInHash() ? "up" : "in");
  const [sent, setSent] = useState<string | null>(null);
  const { busy, error, run, setError } = useAction();

  useEffect(() => {
    if (mode !== "up") return;
    void supabase.rpc("signup_open", { p_token: token }).then(({ data, error }) => setOpen(error ? null : data));
  }, [mode, token]);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const email = String(f.get("email")).trim();
    const password = String(f.get("password") ?? "");
    void run(async () => {
      if (mode !== "reset") setStaysSignedIn(mode === "up" || f.has("stay"));
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === "up") {
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: { data: { display_name: String(f.get("name")).trim(), ...(token ? { invite: token } : {}) }, emailRedirectTo: appUrl() },
        });
        if (error) throw error;
        if (!data.session) setSent(`Wir haben dir an ${email} einen Link geschickt. Öffne ihn auf diesem Gerät, um dein Konto zu bestätigen.`);
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: appUrl() });
        if (error) throw error;
        setSent(`Falls es zu ${email} ein Konto gibt, ist eine E-Mail mit einem Link unterwegs. Öffne ihn auf diesem Gerät.`);
      }
    });
  };
  const go = (m: Mode) => () => {
    setMode(m);
    setSent(null);
    setError(null);
  };

  return (
    <main className="auth">
      <PotRow />
      <div className="auth-box">
        <h1>Casserole</h1>
        <p className="lead">
          {invited
            ? "Jemand möchte Rezepte mit dir teilen. Melde dich an oder erstell ein Konto, dann geht es weiter."
            : "Deine Rezepte aus Kochbuch, Web und Kopf an einem Ort."}
        </p>
        {sent ? <p className="note" role="status">{sent}</p> : mode === "up" && open === false ? (
          <p className="note" role="status">
            {invited ? "Diese Einladung ist abgelaufen oder wurde deaktiviert. Bitte um einen neuen Link." : "Ein neues Konto geht nur mit Einladung. Bitte jemanden, der Casserole schon nutzt, um einen Einladungslink, und öffne ihn auf diesem Gerät."}
          </p>
        ) : (
          <form onSubmit={submit} className="stack" key={mode}>
            {mode === "up" && (
              <label>Name<input className="field" name="name" required maxLength={60} autoComplete="given-name" /></label>
            )}
            <label>E-Mail<input className="field" name="email" type="email" required autoComplete="email" inputMode="email" /></label>
            {mode !== "reset" && (
              <label>
                Passwort
                <input className="field" name="password" type="password" required minLength={mode === "up" ? 8 : undefined}
                  autoComplete={mode === "up" ? "new-password" : "current-password"} />
                {mode === "up" && <span className="small muted">Mindestens 8 Zeichen</span>}
              </label>
            )}
            {mode === "in" && (
              <label className="check stay"><input type="checkbox" name="stay" defaultChecked={staysSignedIn()} /><span>Angemeldet bleiben</span></label>
            )}
            <ErrorNote>{error}</ErrorNote>
            <button className="btn primary wide" disabled={busy}>
              {{ in: "Anmelden", up: "Konto erstellen", reset: "Link schicken" }[mode]}
            </button>
          </form>
        )}
        <p className="auth-switch">
          {mode !== "in" && <button className="text-btn" onClick={go("in")}>Zur Anmeldung</button>}
          {mode === "in" && <button className="text-btn" onClick={go("up")}>Neues Konto erstellen</button>}
          {mode === "in" && <button className="text-btn" onClick={go("reset")}>Passwort vergessen</button>}
        </p>
        <div className="auth-more">
          {!invited && mode !== "reset" && (
            <button type="button" className="btn wide" onClick={startGuest}>
              {local ? "Ohne Konto weiterfahren" : "Ohne Konto starten"}
            </button>
          )}
          {hasApk && <ApkButton className="btn wide" label="Android-App herunterladen" />}
        </div>
      </div>
    </main>
  );
}

export function NewPassword({ onDone }: { onDone: () => void }) {
  const { busy, error, run } = useAction();
  return (
    <main className="auth">
      <div className="auth-box">
        <h1>Neues Passwort</h1>
        <form className="stack" onSubmit={(e) => {
          e.preventDefault();
          const password = String(new FormData(e.currentTarget).get("password"));
          void run(async () => {
            const { error } = await supabase.auth.updateUser({ password });
            if (error) throw error;
            onDone();
          });
        }}>
          <label>Passwort<input className="field" name="password" type="password" required minLength={8} autoComplete="new-password" /></label>
          <ErrorNote>{error}</ErrorNote>
          <button className="btn primary wide" disabled={busy}>Passwort speichern</button>
        </form>
      </div>
    </main>
  );
}
