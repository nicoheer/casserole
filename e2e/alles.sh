#!/usr/bin/env bash
# Alle Browsertests. Die Bildschirmfotos liegen danach in $E2E_TMP/shots.
# Einzeln: e2e/start.sh && python3 e2e/woche.py
set -uo pipefail
cd "$(dirname "$0")"
rot=0
lauf() { echo "== $1"; timeout 400 python3 "$1.py" || { echo "GESCHEITERT: $1"; rot=1; }; }
trap './start.sh stop' EXIT
./start.sh datenbank || rot=1
# Diese bauen aufeinander auf: rezepte.py legt Konten und Rezepte an
./start.sh && { lauf rezepte; lauf eintraege; lauf fotos; lauf woche; lauf wischen; } || rot=1
./start.sh && { lauf zu_zweit; lauf alles_teilen; lauf teilen; lauf android; lauf ausschnitt; lauf widget; } || rot=1
./start.sh && lauf sicher || rot=1
./start.sh && lauf ohne_konto || rot=1
exit $rot
