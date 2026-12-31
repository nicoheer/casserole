"""Gemeinsames für alle Browsertests. Der Server läuft über e2e/start.sh."""
import datetime, os, subprocess, sys
from playwright.sync_api import Browser, expect, sync_playwright

HIER = os.path.dirname(os.path.abspath(__file__)) + "/"
R = os.path.dirname(HIER[:-1]) + "/"          # Projekt
TMP = os.environ.get("E2E_TMP", "/tmp/casserole-e2e") + "/"
U = "http://127.0.0.1:5199/casserole/"        # die fertig gebaute App
I = HIER + "bilder/"
S = TMP + "shots/"                            # Bildschirmfotos
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")
os.makedirs(S, exist_ok=True)


def ok(text):
    print("ok  ", text, flush=True)


def sql(query):
    return subprocess.run(["psql", "-h", TMP + "pg", "-p", "5544", "-U", "postgres", "-d", "cass", "-tAqc", query],
                          capture_output=True, text=True, check=True).stdout.strip()


def fertig(logs):
    """Fehler in der Browserkonsole lassen den Test scheitern. Echtzeit (WebSocket) ist nicht nachgebaut."""
    logs = [l for l in logs if "WebSocket" not in str(l)]
    if logs:
        print("Konsole:", *logs, sep="\n  ")
        sys.exit(1)


# Jeder Browser startet am Mittwoch, 30. Dezember 2026, 10 Uhr, damit die Tests an jedem Wochentag gleich laufen.
# Die Einführung gilt als gesehen, und der Service Worker bleibt weg, ausser ein Test verlangt ihn.
_neu = Browser.new_context


def _new_context(self, service_workers="block", **k):
    c = _neu(self, service_workers=service_workers, timezone_id="Europe/Zurich", **k)
    c.add_init_script("try{localStorage.setItem('casserole.einfuehrung','gesehen')}catch(e){}")
    c.clock.install(time=datetime.datetime(2026, 12, 30, 9, tzinfo=datetime.timezone.utc))
    c.clock.resume()
    return c


Browser.new_context = _new_context
