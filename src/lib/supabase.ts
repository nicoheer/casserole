import { createClient } from "@supabase/supabase-js";
import { guest, online } from "./guest.ts";
import { localBackend } from "./localBackend.ts";
import { authStorage } from "./stay.ts";

export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL;
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY;

export const supabase = guest ? localBackend() : createClient(SUPABASE_URL, SUPABASE_KEY, {
  // pkce legt Anmelde-Codes in ?code=..., der Teil nach # gehört dem Router
  auth: { flowType: "pkce", persistSession: true, storage: authStorage, autoRefreshToken: true, detectSessionInUrl: true },
});

export const appUrl = () => location.origin + location.pathname;

export const isNetworkError = (e: unknown) =>
  !online() || /failed to fetch|networkerror|load failed/i.test((e as { message?: string } | null)?.message ?? "");

/** Verständliche Meldung statt technischem Text */
export function errorText(e: unknown): string {
  const err = e as { code?: string; message?: string; status?: number } | null;
  const code = err?.code ?? "";
  const msg = err?.message ?? "";
  if (msg === "invite_required" || /database error saving new user/i.test(msg)) return "Ein neues Konto geht nur mit einem gültigen Einladungslink.";
  if (msg === "bad_backup") return "Das ist keine Sicherung von Casserole.";
  if (/failed to fetch|networkerror|load failed/i.test(msg)) return "Keine Verbindung. Prüfe dein Internet und versuche es nochmals.";
  const known: Record<string, string> = {
    invalid_credentials: "E-Mail oder Passwort stimmt nicht.",
    email_not_confirmed: "Bestätige zuerst den Link in der E-Mail, die wir dir geschickt haben.",
    user_already_exists: "Zu dieser E-Mail gibt es schon ein Konto. Melde dich an.",
    email_exists: "Zu dieser E-Mail gibt es schon ein Konto. Melde dich an.",
    weak_password: "Das Passwort ist zu schwach. Nimm mindestens 8 Zeichen, gemischt.",
    same_password: "Das ist dein bisheriges Passwort. Wähle ein neues.",
    email_address_invalid: "Diese E-Mail-Adresse wird nicht akzeptiert.",
    email_address_not_authorized: "An diese Adresse kann zurzeit keine E-Mail verschickt werden.",
    over_email_send_rate_limit: "Zu viele E-Mails in kurzer Zeit. Warte eine Stunde und versuche es nochmals.",
    over_request_rate_limit: "Zu viele Versuche. Warte ein paar Minuten.",
    signup_disabled: "Neue Konten sind zurzeit nicht möglich.",
    "42501": "Dafür fehlt dir die Berechtigung.",
    P0002: "Dieser Einladungslink ist abgelaufen oder wurde deaktiviert.",
  };
  if (known[code]) return known[code];
  console.error(e);
  return "Das hat nicht geklappt. Versuche es nochmals.";
}
