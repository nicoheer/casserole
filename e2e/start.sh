#!/usr/bin/env bash
# Startet alles, was die App braucht, auf diesem Rechner: Postgres, PostgREST, die Funktion import-recipe und die
# gebaute App. Jeder Aufruf beginnt mit einer leeren Datenbank. «start.sh stop» beendet alles.
set -euo pipefail
cd "$(dirname "$0")/.."
export E2E_TMP="${E2E_TMP:-/tmp/casserole-e2e}"
T="$E2E_TMP"; BIN="$(ls -d /usr/lib/postgresql/*/bin | tail -1)"
mkdir -p "$T"

pg() { if [ "$(id -u)" = 0 ]; then su postgres -c "$(printf '%q ' "$@")"; else "$@"; fi; } # Postgres läuft nicht als root
stop() { if [ -f "$T/pids" ]; then xargs -r kill <"$T/pids" 2>/dev/null || true; rm -f "$T/pids"; sleep 0.5; fi; }
warte() { for _ in $(seq 100); do curl -s -o /dev/null "$1" && return; sleep 0.2; done; echo "$1 antwortet nicht"; tail -n 5 "$T"/{app,rest,supabase,funktion}.log; exit 1; }
los() { local log="$1"; shift; "$@" >"$T/$log.log" 2>&1 & echo $! >>"$T/pids"; }

stop
if [ "${1:-}" = stop ]; then [ -d "$T/pg/data" ] && pg "$BIN/pg_ctl" -D "$T/pg/data" -m immediate stop >/dev/null || true; exit; fi

if [ ! -d "$T/pg/data" ]; then
  mkdir -p "$T/pg"; [ "$(id -u)" = 0 ] && chown postgres "$T/pg"
  pg "$BIN/initdb" -D "$T/pg/data" -U postgres -A trust -E UTF8 >/dev/null
fi
pg_isready -h "$T/pg" -p 5544 -q || pg "$BIN/pg_ctl" -D "$T/pg/data" -o "-p 5544 -k $T/pg -c wal_level=logical -c fsync=off" -l "$T/pg/log" -w start >/dev/null

# PostgREST ist der Teil von Supabase, der die Zugriffsregeln der Datenbank durchsetzt
if [ ! -x "$T/postgrest" ]; then
  curl -sfL https://github.com/PostgREST/postgrest/releases/download/v13.0.4/postgrest-v13.0.4-linux-static-x86-64.tar.xz | tar xJ -C "$T"
fi

export PGOPTIONS="-c client_min_messages=warning"
P="psql -h $T/pg -p 5544 -U postgres -v ON_ERROR_STOP=1 -q"
$P -d postgres -c "drop database if exists cass with (force)" -c "create database cass"
$P -d cass -f e2e/nachbau.sql
for f in supabase/migrations/*.sql; do $P -d cass -f "$f"; done
if [ "${1:-}" = datenbank ]; then # Zugriffsregeln prüfen, dafür braucht es keine App
  PGOPTIONS="" $P -d cass -f supabase/tests/access.sql >"$T/access.log" 2>&1 || { grep -E "FEHLER|ERROR|CONTEXT|LINE" "$T/access.log"; exit 1; }
  echo "Zugriffsregeln: $(grep -c 'ok  ' "$T/access.log") Prüfungen ok"; exit
fi
# Die Tests melden sich ohne Einladung an. sicher.py stellt die richtige Regel wieder her und prüft sie.
$P -d cass -c "create or replace function private.signup_open(p_token text) returns boolean language sql stable security definer set search_path = '' as 'select true'"

cat >"$T/postgrest.conf" <<CONF
db-uri = "postgres://authenticator:x@127.0.0.1:5544/cass"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "lokaler-test-schluessel-mit-genug-zeichen-1234567890"
server-port = 3011
db-extra-search-path = "public, extensions"
CONF
rm -rf "$T/dateien" "$T"/gem*
command -v "${DENO:-deno}" >/dev/null || { echo "Deno fehlt. Installieren oder den Pfad in DENO angeben."; exit 1; }
export VITE_SUPABASE_URL=http://127.0.0.1:3010 VITE_SUPABASE_KEY=sb_publishable_test
npx vite build --outDir "$T/dist" --emptyOutDir --logLevel warn
los rest "$T/postgrest" "$T/postgrest.conf"
los supabase node e2e/supabase.mjs
SUPABASE_URL=$VITE_SUPABASE_URL GEMINI_API_KEY=test DENO_SERVE_ADDRESS=tcp:127.0.0.1:3012 los funktion "${DENO:-deno}" run -A --preload ./e2e/aussenwelt.ts supabase/functions/import-recipe/index.ts
los app node_modules/.bin/vite preview --outDir "$T/dist" --port 5199 --strictPort --host 127.0.0.1
warte http://127.0.0.1:5199/casserole/; warte http://127.0.0.1:3011/; warte http://127.0.0.1:3010/; warte http://127.0.0.1:3012/
