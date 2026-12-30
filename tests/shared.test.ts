import assert from "node:assert/strict";
import { test } from "node:test";
import { sharedFromSearch, sortShared } from "../src/lib/shared.ts";

test("Geteiltes aus der Adresse: kodiert, unverändert angehängt und wie früher", () => {
  assert.equal(sharedFromSearch("?teilen=https%3A%2F%2Ffooby.ch%2Fa%3Fx%3D1%26y%3D2"), "https://fooby.ch/a?x=1&y=2");
  assert.equal(sharedFromSearch("?teilen=https://fooby.ch/a%20b?x=1&y=2"), "https://fooby.ch/a%20b?x=1&y=2");
  assert.equal(sharedFromSearch("?teilen=100%25%20Mehl"), "100% Mehl");
  assert.equal(sharedFromSearch("?teilen=100% Mehl"), "100% Mehl");
  assert.equal(sharedFromSearch("?url=https%3A%2F%2Ffooby.ch"), "https://fooby.ch");
  assert.equal(sharedFromSearch(""), null);
});

test("Link, Instagram oder ganzer Rezepttext", () => {
  const recipe = "Tomatensuppe\n1 kg Tomaten\n2 Zwiebeln\n1 dl Rahm\nZwiebeln andünsten, Tomaten dazugeben, 20 Minuten kochen, pürieren und mit Rahm verfeinern.";
  assert.deepEqual(sortShared("Zürcher Geschnetzeltes\nhttps://fooby.ch/g"), { way: "link", link: "https://fooby.ch/g" });
  assert.deepEqual(sortShared("Schau dir das an: https://www.instagram.com/reel/AbC/?igsh=geheim"), { way: "insta", link: "https://www.instagram.com/reel/AbC/" });
  assert.deepEqual(sortShared(`${recipe}\nhttps://www.instagram.com/p/AbC/?igsh=x`), { way: "text", link: "https://www.instagram.com/p/AbC/" });
  assert.equal(sortShared(recipe).way, "text");
  assert.equal(sortShared("250 g Mehl, 2 Eier, verrühren und backen.\nhttps://a.ch/b").way, "link");
  assert.deepEqual(sortShared("250 g Mehl, 2 Eier, verrühren und backen.\nhttps://a.ch/b", true), { way: "text", link: "https://a.ch/b" });
  assert.equal(sortShared("").way, "none");
});
