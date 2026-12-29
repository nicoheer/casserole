// Hält die App-Hülle bereit, damit Casserole auch bei schlechtem Empfang in der Küche startet.
// Rezeptdaten und Bilder laufen nicht durch diesen Zwischenspeicher.
const CACHE = "casserole-v2";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add("./")).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;

  if (e.request.mode === "navigate") {
    e.respondWith(
      fetch(e.request.url, { cache: "no-cache" })
        .then((res) => {
          if (res.ok && !url.search) {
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
