import assert from "node:assert/strict";
import { test } from "node:test";
import { unzip, zip } from "../src/lib/zip.ts";

const bytes = (s: string) => new TextEncoder().encode(s);

test("Sicherung packen und wieder lesen, auch Umlaute und leere Dateien", async () => {
  const files = [{ name: "Rezepte lesen.html", data: bytes("<h1>Zürcher Geschnetzeltes</h1>") }, { name: "bilder/ä/1.jpg", data: Uint8Array.of(255, 216, 0, 80, 75) }, { name: "leer", data: new Uint8Array() }];
  const back = unzip(await zip(files).arrayBuffer());
  assert.deepEqual([...back].map(([name, data]) => ({ name, data })), files);
});

test("Fremde oder abgeschnittene Datei", async () => {
  assert.throws(() => unzip(bytes("kein Archiv, nur ein Text").buffer as ArrayBuffer), /bad_backup/);
  const whole = await zip([{ name: "a", data: bytes("abc") }]).arrayBuffer();
  assert.throws(() => unzip(whole.slice(0, whole.byteLength - 5)), /bad_backup/);
});
