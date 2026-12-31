/**
 * Casserole ohne Konto: Alles liegt nur auf diesem Gerät (localBackend.ts). Der Wechsel lädt die App neu, damit nie
 * beides gemischt läuft. Einladungen und Links aus E-Mails brauchen ein Konto und führen zur Anmeldung.
 */
const FLAG = "casserole.gast";
const read = () => {
  try {
    return localStorage.getItem(FLAG);
  } catch {
    return null;
  }
};

export const guest = read() === "1" && !/^#\/einladung\//.test(location.hash) && !/[?&]code=/.test(location.search);

/** Ohne Konto liegt alles auf dem Gerät, dann spielt der Empfang keine Rolle */
export const online = () => guest || navigator.onLine;

export function startGuest() {
  try {
    localStorage.setItem(FLAG, "1");
  } catch { /* gesperrt: ohne Speicher geht es nur mit Konto */ }
  // Bittet den Browser, die Rezepte bei Platzmangel nicht wegzuräumen
  void Promise.resolve(navigator.storage?.persist?.()).catch(() => {}).finally(() => {
    history.replaceState(null, "", location.pathname);
    location.reload();
  });
}

/** Zurück zur Anmeldung. Die Rezepte auf dem Gerät bleiben. */
export function endGuest() {
  forgetGuest();
  history.replaceState(null, "", location.pathname);
  location.reload();
}
export function forgetGuest() {
  try {
    localStorage.removeItem(FLAG);
  } catch { /* egal */ }
}
