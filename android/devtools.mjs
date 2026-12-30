// Fragt die offene Seite, ob das geteilte Bild angekommen ist
const tabs = await (await fetch("http://localhost:9222/json")).json();
const tab = tabs.find((t) => t.type === "page" && t.url.includes("/casserole/"));
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((ok) => ws.addEventListener("open", ok));
const expression = `(async () => { const c = await caches.open("casserole-geteilt"); const out = []; for (const k of await c.keys()) { const r = await c.match(k); out.push([k.url, r.headers.get("content-type"), (await r.blob()).size]); } return JSON.stringify({ url: location.href, frei: document.documentElement.clientHeight, sw: !!navigator.serviceWorker.controller, out }); })()`;
ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression, awaitPromise: true } }));
ws.addEventListener("message", (m) => {
  console.log("ANGEKOMMEN", JSON.parse(m.data).result?.result?.value ?? m.data);
  process.exit();
});
