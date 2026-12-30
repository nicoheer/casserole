/** So stark muss ein Ruck sein (m/s², ohne Erdanziehung). Gehen und Hinlegen bleiben darunter. */
const FORCE = 13;
const JERKS = 4;
const WINDOW = 1100;
const PAUSE = 1800;

/** Erkennt Schütteln: mehrere kräftige Rucke mit Richtungswechsel innert einer Sekunde */
export function shakeDetector() {
  const gravity = [0, 0, 0];
  let started = false;
  let jerks: number[] = [];
  let last: number[] | null = null;
  let quietUntil = 0;
  return (x: number, y: number, z: number, now: number): boolean => {
    const v = [x, y, z];
    // Die Erdanziehung ist das, was sich langsam ändert
    for (let i = 0; i < 3; i++) gravity[i] = started ? gravity[i] * 0.9 + v[i] * 0.1 : v[i];
    started = true;
    const f = v.map((n, i) => n - gravity[i]);
    if (now < quietUntil || Math.hypot(...f) < FORCE) return false;
    // Nur zählen, wenn es in die Gegenrichtung geht
    if (last && f[0] * last[0] + f[1] * last[1] + f[2] * last[2] > 0) return false;
    last = f;
    jerks = [...jerks.filter((t) => now - t < WINDOW), now];
    if (jerks.length < JERKS) return false;
    jerks = [];
    last = null;
    quietUntil = now + PAUSE;
    return true;
  };
}
