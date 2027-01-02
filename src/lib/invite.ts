/**
 * Einladung über die Anmeldung hinweg merken: Wer das Konto per E-Mail bestätigt, kommt ohne den Link zurück.
 */
const KEY = "casserole.einladung";
export const inviteInHash = () => location.hash.match(/^#\/einladung\/([0-9a-f]{20,}(?:-[0-9a-f]{20,})?)/)?.[1] ?? null;

/** «Alle teilen» kann den Wochenplan mitnehmen: Dann stehen zwei Einladungen im selben Link, zuerst die Sammlung. */
export const joinTokens = (first: string, plan?: string) => (plan ? `${first}-${plan}` : first);
export const splitTokens = (token: string): [string, string | undefined] => {
  const [first, plan] = token.split("-");
  return [first, plan || undefined];
};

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
