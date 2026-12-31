/**
 * Einladung über die Anmeldung hinweg merken: Wer das Konto per E-Mail bestätigt, kommt ohne den Link zurück.
 */
const KEY = "casserole.einladung";
export const inviteInHash = () => location.hash.match(/^#\/einladung\/([0-9a-f]{20,})/)?.[1] ?? null;

export function rememberedInvite(): string | null {
  const now = inviteInHash();
  try {
    if (now) localStorage.setItem(KEY, now);
    return now ?? localStorage.getItem(KEY);
  } catch {
    return now;
  }
}
export function forgetInvite() {
  try {
    localStorage.removeItem(KEY);
  } catch { /* egal */ }
}
