/** Chrome meldet auf Android und am Computer, wenn sich die App installieren lässt */
type Prompt = Event & { prompt: () => Promise<unknown> };
let waiting: Prompt | null = null;
const listeners = new Set<() => void>();
const set = (p: Prompt | null) => {
  waiting = p;
  listeners.forEach((l) => l());
};
window.addEventListener("beforeinstallprompt", (e) => set(e as Prompt));
window.addEventListener("appinstalled", () => set(null));

export const installPrompt = {
  get: () => waiting,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  async show() {
    const p = waiting;
    set(null); // lässt sich nur einmal zeigen
    await p?.prompt();
  },
};
