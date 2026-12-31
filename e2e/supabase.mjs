// Nachbildung von Supabase für lokale Tests: Anmeldung und Dateien vereinfacht, Daten über das echte PostgREST, Funktionen als echter Code in Deno
import http from "node:http"; import crypto from "node:crypto"; import { execFileSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
const SECRET = "lokaler-test-schluessel-mit-genug-zeichen-1234567890", TMP = process.env.E2E_TMP, FILES = TMP + "/dateien"; fs.mkdirSync(FILES, { recursive: true });
const b64 = (x) => Buffer.from(typeof x === "string" ? x : JSON.stringify(x)).toString("base64url");
const sign = (p) => { const h = b64({ alg: "HS256", typ: "JWT" }) + "." + b64(p); return h + "." + crypto.createHmac("sha256", SECRET).update(h).digest("base64url"); };
const sql = (q, role) => execFileSync("psql", ["-h", TMP + "/pg", "-p", "5544", "-U", "postgres", "-d", "cass", "-tAq", "-v", "ON_ERROR_STOP=1", "-c", q], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const lit = (s) => "'" + String(s).replaceAll("'", "''") + "'";
const user = (id) => { const [e, n] = sql(`select email||'|'||coalesce(raw_user_meta_data->>'display_name','') from auth.users where id=${lit(id)}`).split("|"); return { id, aud: "authenticated", role: "authenticated", email: e, user_metadata: { display_name: n }, app_metadata: {}, created_at: "2026-01-01T00:00:00Z" }; };
const session = (id) => ({ access_token: sign({ sub: id, role: "authenticated", aud: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 }), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: "r-" + id, user: user(id) });
const sub = (req) => { try { return JSON.parse(Buffer.from(req.headers.authorization.split(".")[1], "base64url")).sub; } catch { return null; } };
const asUser = (id, q) => sql(`begin; set local role authenticated; select set_config('request.jwt.claims', ${lit(JSON.stringify({ sub: id, role: "authenticated" }))}, true); ${q}; commit;`).split("\n").slice(1).join("\n");
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "access-control-expose-headers": "*" };
http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c); const body = Buffer.concat(chunks);
  const u = new URL(req.url, "http://x"); const send = (s, o, h = {}) => { res.writeHead(s, { ...cors, "content-type": "application/json", ...h }); res.end(Buffer.isBuffer(o) ? o : JSON.stringify(o)); };
  try {
    if (req.method === "OPTIONS") return send(200, {}, { "access-control-allow-headers": req.headers["access-control-request-headers"] ?? "*", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE" });
    const j = () => JSON.parse(body.toString() || "{}");
    if (u.pathname === "/auth/v1/signup") { const { email, password, data } = j(); if (sql(`select 1 from auth.users where email=${lit(email)}`)) return send(422, { code: "user_already_exists", error_code: "user_already_exists", msg: "exists" }); const id = sql(`insert into auth.users(email,pw,raw_user_meta_data) values(${lit(email)},${lit(password)},${lit(JSON.stringify(data ?? {}))}) returning id`); return send(200, session(id)); }
    if (u.pathname === "/auth/v1/token") { const b = j(); if (u.searchParams.get("grant_type") === "refresh_token") return send(200, session(b.refresh_token.slice(2))); const id = sql(`select id from auth.users where email=${lit(b.email)} and pw=${lit(b.password)}`); return id ? send(200, session(id)) : send(400, { code: "invalid_credentials", error_code: "invalid_credentials", msg: "Invalid login credentials" }); }
    if (u.pathname === "/auth/v1/user") return send(200, user(sub(req)));
    if (u.pathname === "/auth/v1/logout") return send(204, {});
    if (u.pathname.startsWith("/storage/v1/")) {
      const p = decodeURIComponent(u.pathname.slice(12)); let m;
      if (req.method === "POST" && p === "object/sign/recipe-images") { const { paths } = j(); const ok = new Set(paths.length ? asUser(sub(req), `select name from storage.objects where name in (${paths.map(lit).join(",")})`).split("\n") : []); return send(200, paths.map((x) => ok.has(x) ? { path: x, signedURL: `/object/sign/recipe-images/${x}?token=t`, error: null } : { path: x, signedURL: null, error: "Either the object does not exist or you do not have access to it" })); }
      if (req.method === "GET" && (m = p.match(/^object\/sign\/recipe-images\/(.+)$/))) return send(200, fs.readFileSync(path.join(FILES, m[1].replaceAll("/", "_"))), { "content-type": "image/jpeg", "cache-control": "max-age=3600" });
      if (req.method === "POST" && (m = p.match(/^object\/recipe-images\/(.+)$/))) { asUser(sub(req), `insert into storage.objects(bucket_id,name) values('recipe-images',${lit(m[1])})`); let d = body; const bd = (req.headers["content-type"] ?? "").match(/boundary=(.+)/); if (bd) { const s = d.indexOf(Buffer.from([0xff, 0xd8])); d = d.subarray(s, d.lastIndexOf("--" + bd[1] + "--") - 2); } fs.writeFileSync(path.join(FILES, m[1].replaceAll("/", "_")), d); return send(200, { Key: m[1], Id: "x", path: m[1] }); }
      if (req.method === "GET" && (m = p.match(/^object\/recipe-images\/(.+)$/))) { if (!asUser(sub(req), `select name from storage.objects where name = ${lit(m[1])}`)) return send(400, { statusCode: "404", error: "not_found", message: "Object not found" }); res.writeHead(200, { "content-type": "image/jpeg", "access-control-allow-origin": "*" }); return res.end(fs.readFileSync(path.join(FILES, m[1].replaceAll("/", "_")))); }
      if (req.method === "DELETE") { const { prefixes } = j(); asUser(sub(req), `delete from storage.objects where name in (${prefixes.map(lit).join(",")})`); return send(200, []); }
    }
    const target = u.pathname.startsWith("/rest/v1/") ? "http://127.0.0.1:3011" + u.pathname.slice(8) + u.search : u.pathname.startsWith("/functions/v1/") ? "http://127.0.0.1:3012/" : null;
    if (!target) return send(404, { msg: "nicht nachgebildet" });
    const h = { ...req.headers }; for (const k of ["host", "connection", "content-length", "apikey", "accept-encoding"]) delete h[k];
    if (h.authorization?.startsWith("Bearer sb_")) delete h.authorization;
    const r = await fetch(target, { method: req.method, headers: h, body: ["GET", "HEAD"].includes(req.method) ? undefined : body });
    const out = Buffer.from(await r.arrayBuffer()); const rh = Object.fromEntries([...r.headers].filter(([k]) => !/^(content-encoding|transfer-encoding|content-length|connection|access-control)/.test(k)));
    res.writeHead(r.status, { ...rh, ...cors }); res.end(r.status === 204 ? undefined : out);
  } catch (e) { const m = String(e.stderr ?? e.stack); console.error(req.method, req.url, m.slice(0, 400)); send(/row-level security/.test(m) ? 403 : 500, { statusCode: "403", error: "Unauthorized", message: m.slice(0, 200) }); }
}).listen(3010, () => console.log("gateway 3010"));
