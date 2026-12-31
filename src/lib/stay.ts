/**
 * «Angemeldet bleiben»: Mit Häkchen liegt die Anmeldung dauerhaft auf dem Gerät, ohne nur bis zum Schliessen von
 * Browser oder App. Vorgabe ist angemeldet bleiben.
 */
const KEY = "casserole.bleiben";
export const staysSignedIn = () => {
  try {
    return localStorage.getItem(KEY) !== "0";
  } catch {
    return true;
  }
};
export function setStaysSignedIn(on: boolean) {
  try {
    if (on) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, "0");
  } catch { /* gesperrt: dann bleibt ohnehin nichts */ }
}

/** Speicher für die Anmeldung. Der Prüfcode für Links aus E-Mails muss auch in einem neuen Fenster da sein. */
export const authStorage = {
  getItem: (key: string) => sessionStorage.getItem(key) ?? localStorage.getItem(key),
  setItem: (key: string, value: string) => {
    const [to, other] = staysSignedIn() || key.endsWith("-code-verifier") ? [localStorage, sessionStorage] : [sessionStorage, localStorage];
    to.setItem(key, value);
    other.removeItem(key);
  },
  removeItem: (key: string) => {
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  },
};
