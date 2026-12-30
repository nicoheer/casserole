// Hält die App-Hülle bereit, damit Casserole auch bei schlechtem Empfang in der Küche startet.
// Rezeptdaten und Bilder laufen nicht durch diesen Zwischenspeicher.
const CACHE = "casserole-v2";
/** Aus einer anderen App Geteiltes, bis die Seite es abholt (src/lib/shared.ts) */
const SHARED = "casserole-geteilt";

/** Android schickt Geteiltes als Formular. Nichts davon geht an den Server. */
async function receive(request) {
  try {
    const form = await request.formData();
    const photos = form.getAll("photos").filter((f) => f instanceof File && f.size).slice(0, 5);
    const text = ["title", "text", "url"].map((k) => form.get(k)).filter((t) => typeof t === "string" && t).join("\n");
    await caches.delete(SHARED);
    const cache = await caches.open(SHARED);
    await Promise.all(photos.map((f, i) => cache.put(`bild-${i}`, new Response(f, { headers: { "content-type": f.type } }))));
    await cache.put("text", new Response(JSON.stringify({ text, photos: photos.length })));
  } catch (e) {
    console.error(e);
  }
  return Response.redirect("./?geteilt", 303);
}

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add("./")).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== SHARED).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method === "POST" && url.origin === location.origin && url.search === "?teilen") return e.respondWith(receive(e.request));
  if (e.request.method !== "GET" || url.origin !== location.origin) return;

  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request.url, { cache: "no-cache" })
        .then((res) => {
          if (res.ok && !url.search && url.href === new URL("./", self.registration.scope).href) {
            const copy = res.clone();
            e.waitUntil(caches.open(CACHE).then((c) => c.put("./", copy)));
          }
          return res;
        })
        .catch(async () => (await caches.match("./")) ?? Response.error()),
    );
  } else if (url.pathname.includes("/assets/")) {
    // Dateinamen enthalten eine Prüfsumme, der Inhalt ändert sich nie
    e.respondWith(
      caches.match(e.request).then((hit) => hit ?? fetch(e.request).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
        }
        return res;
      })),
    );
  }
});
