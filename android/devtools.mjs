// Führt einen Ausdruck in der offenen Seite aus und gibt das Ergebnis als JSON aus
const tabs = await (await fetch("http://localhost:9222/json")).json();
const tab = tabs.find((t) => t.type === "page" && t.url.includes("/casserole/"));
if (!tab) { console.error("Seite nicht gefunden", tabs.map((t) => t.url)); process.exit(1); }
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((ok, fail) => { ws.addEventListener("open", ok); ws.addEventListener("error", fail); });
ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: process.argv[2], returnByValue: true, replMode: true, awaitPromise: true, userGesture: true } }));
ws.addEventListener("message", (m) => {
  const r = JSON.parse(m.data).result;
  if (r?.exceptionDetails) console.error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  console.log(JSON.stringify(r?.result?.value ?? null));
  process.exit();
});
setTimeout(() => process.exit(2), 40000);
