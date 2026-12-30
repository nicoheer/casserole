"""Läuft auf dem simulierten Handy bei GitHub: Casserole installieren und aus echten Apps heraus teilen."""
import json, os, re, subprocess, time, urllib.request
import xml.etree.ElementTree as ET
P = "io.github.nicoheer.casserole"
os.makedirs("shots", exist_ok=True)
REZEPT = "https://fooby.ch/en/recipes/rezept-detail.id-24923.html"
INSTA = "https://www.instagram.com/reel/DAbCdEfGhIj/?igsh=MXRlc3Q="
results = []

def adb(*a, raw=False, t=90):
    try: r = subprocess.run(["adb", *a], capture_output=True, timeout=t)
    except subprocess.TimeoutExpired: return b"" if raw else "(Zeit abgelaufen)"
    return r.stdout if raw else (r.stdout + r.stderr).decode("utf8", "replace").strip()
sh = lambda c, **k: adb("shell", c, **k)
def shot(n): open(f"shots/{n}.png", "wb").write(adb("exec-out", "screencap", "-p", raw=True))
def nodes():
    for _ in range(3):
        sh("uiautomator dump /sdcard/ui.xml"); x = adb("exec-out", "cat", "/sdcard/ui.xml", raw=True)
        try: return [n.attrib for n in ET.fromstring(x).iter("node")]
        except ET.ParseError: time.sleep(1)
    return []
def tap(pattern, tries=6, last=False):
    for _ in range(tries):
        hit = [n for n in nodes() if re.fullmatch(pattern, n.get("text", "")) or re.fullmatch(pattern, n.get("content-desc", ""))]
        if hit:
            x1, y1, x2, y2 = map(int, re.findall(r"\d+", hit[-1 if last else 0]["bounds"])); sh(f"input tap {(x1+x2)//2} {(y1+y2)//2}"); time.sleep(2); return True
        time.sleep(1.5)
    return False
def texts(): return sorted({t for n in nodes() for t in (n.get("text"), n.get("content-desc")) if t})[:60]
def focus(): return re.sub(r".*u0 ", "", sh("dumpsys window | grep mCurrentFocus | tail -1"))
why = ""
def page():
    global why
    sock = re.findall(r"@(\S*devtools_remote\S*)", sh("cat /proc/net/unix"))
    if not sock: why = "kein Anschluss"; return None
    adb("forward", "tcp:9222", f"localabstract:{'chrome_devtools_remote' if 'chrome_devtools_remote' in sock else sock[0]}")
    try: tabs = json.load(urllib.request.urlopen("http://localhost:9222/json", timeout=8))
    except Exception as e: why = f"{sock} {e!r}"; return None
    why = str([t["url"] for t in tabs])[:300]
    return [t["url"] for t in tabs if t["type"] == "page" and "/casserole/" in t["url"]]
def cached():
    r = subprocess.run(["node", "devtools.mjs"], capture_output=True, text=True, timeout=40); return (r.stdout + r.stderr).strip()[-400:]
def report(name, good, extra=""):
    results.append((name, good)); print(("ok   " if good else "FEHLT ") + name, extra, flush=True)
def wait_for(rx, secs=30):
    u = None
    for i in range(secs // 2):
        if i % 4 == 1: tap("(?i)no thanks|wait|not now", 1) # Hinweise von Chrome und Android wegtippen
        u = page()
        if u and any(re.search(rx, x) for x in u): return True, u
        time.sleep(2)
    return False, u
def choose(name, rx):
    """Im Teilen-Menü Casserole wählen und schauen, was ankommt"""
    time.sleep(2); shot(name + "-menue")
    if not tap("(Share with )?Casserole", 3):
        sh("input swipe 540 1900 540 700 300"); time.sleep(1.5); shot(name + "-menue2")
        if not tap("(Share with )?Casserole", 3): return report(name, False, f"nicht im Menü: {focus()} {texts()}")
    if "ResolverActivity" in focus(): tap("(?i)just once", 2)
    good, u = wait_for(rx); shot(name + "-da"); report(name, good, u if good else f"{u} {why} {focus()} {texts()[:12]}")
def home(): sh("input keyevent 3"); time.sleep(1)
def clear(): sh(f"am force-stop {P}"); sh("am force-stop com.android.chrome"); home()

adb("root"); time.sleep(3); adb("wait-for-device")
print(adb("install", "-r", "app/build/outputs/apk/probe/app-probe.apk"))
sh("echo 'chrome --disable-fre --no-first-run --no-default-browser-check --remote-allow-origins=* --disable-digital-asset-link-verification-for-url=https://nicoheer.github.io' > /data/local/tmp/chrome-command-line")
sh("am set-debug-app --persistent com.android.chrome"); sh("settings put global hide_error_dialogs 1"); sh("settings put global development_settings_enabled 1"); sh("settings put global adb_enabled 1"); sh("pm grant com.android.chrome android.permission.POST_NOTIFICATIONS"); time.sleep(20)
print("Flags", sh("ls -lZ /data/local/tmp/chrome-command-line; cat /data/local/tmp/chrome-command-line; whoami"))
print("Chrome", sh("dumpsys package com.android.chrome | grep versionName | head -1"))
print("Apps", sh("pm list packages | grep -E 'photos|documentsui|gallery|chrome|browser|gm$|messaging'"))
for a, t in (("SEND", "text/plain"), ("SEND", "image/png"), ("SEND", "image/jpeg"), ("SEND_MULTIPLE", "image/*")):
    report(f"Angemeldet für {a} {t}", P in sh(f"cmd package query-activities --brief -a android.intent.action.{a} -t '{t}'"))

def log(n=70):
    lines = [l for l in adb("logcat", "-d", "-v", "brief").splitlines() if re.search(r"nicoheer|FATAL|Caused by|Exception|CustomTab|TWALaunch|TrustedWeb|ActivityTaskManager: (START|Displayed)|cr_(Chrome|Launch|Twa|Verif|Origin|First)", l) and "uiautomator" not in l]
    print("PROTOKOLL\n" + "\n".join("L " + l[:230] for l in lines[:n]), flush=True)
adb("logcat", "-c"); print(sh(f"am start -W -n {P}/.MainActivity")); time.sleep(25); shot("1-start"); time.sleep(10); shot("1-start"); print("Fenster", focus(), texts()[:15])
good, u = wait_for(r"/casserole/", 40); report("App startet und zeigt Casserole", good, u or f"{why} {focus()} {texts()[:12]}")
if not good: log(); raise SystemExit("App startet nicht")
print(cached())
print("Anschlüsse", sh("cat /proc/net/unix | grep -i devtools"))

# Instagram, Fooby-App und andere geben Text mit Link weiter. Das Menü ist das von Android.
def implicit(name, extras, mime, rx):
    clear(); print(sh(f"am start -a android.intent.action.SEND -t {mime} {extras}").splitlines()[-1:]); choose(name, rx)
implicit("Instagram-Link", f"--es android.intent.extra.TEXT '{INSTA}'", "text/plain", r"teilen=https%3A%2F%2Fwww\.instagram")
implicit("Fooby-App-Text", f"--es android.intent.extra.SUBJECT 'Geschnetzeltes' --es android.intent.extra.TEXT 'Schau dir dieses Rezept an: {REZEPT}'", "text/plain", r"teilen=.*fooby")

# Echter Screenshot, dann «Teilen» in der Vorschau
clear(); sh(f"am start -a android.intent.action.VIEW -d {REZEPT} -n com.android.chrome/com.google.android.apps.chrome.Main"); time.sleep(20); shot("fooby-chrome")
sh("input keyevent 120"); time.sleep(2.5); shot("screenshot-vorschau")
if tap("(?i)share( screenshot)?|teilen", 3): choose("Screenshot teilen", r"geteilt")
else: report("Screenshot teilen", False, texts())
print(cached())

# Chrome: Menü, Teilen
clear(); sh(f"am start -a android.intent.action.VIEW -d {REZEPT} -n com.android.chrome/com.google.android.apps.chrome.Main"); time.sleep(12); tap("(?i)no thanks", 2)
sh("input keyevent 82"); time.sleep(2); shot("chrome-menu")
print("Chrome-Menü", focus(), [t for t in texts() if len(t) < 30][-45:])
if tap("(?i)share(…|\\.\\.\\.)", 3):
    time.sleep(2); shot("chrome-teilen"); print("Chrome-Teilen", [t for t in texts() if len(t) < 30][:40])
    if not any(n.get("text") == "Casserole" for n in nodes()): tap("(?i)more|mehr", 3, last=True)
    choose("Chrome auf fooby.ch", r"teilen=.*fooby")
else: report("Chrome auf fooby.ch", False, texts())

def browser(name, pkg, apk):
    if not os.path.exists(apk): return report(name, False, "APK nicht geladen")
    print(adb("install", "-r", apk, t=300)[-80:]); clear(); sh(f"am start -a android.intent.action.VIEW -d {REZEPT} -p {pkg}"); time.sleep(30); shot(name + "-1")
    for _ in range(8):
        if not tap("(?i)not now|skip|sign in later|start browsing|no thanks|maybe later|agree and continue|continue|later|dismiss|got it|close", 3): break
    sh(f"am start -a android.intent.action.VIEW -d {REZEPT} -p {pkg}"); time.sleep(20); shot(name + "-2")
    for _ in range(8):
        if not tap("(?i)not now|skip|sign in later|start browsing|no thanks|maybe later|agree and continue|continue|later|dismiss|got it|close", 3): break
    print(name, [t for t in texts() if len(t) < 40][:40])
    tap("(?i)(menu|more options|main menu)", 4); shot(name + "-3"); print(name, "Menü", [t for t in texts() if len(t) < 40][:40])
    if tap("(?i)share.*", 4):
        time.sleep(2); shot(name + "-4")
        if not any(n.get("text") == "Casserole" for n in nodes()): tap("(?i)more|mehr", 2, last=True)
        choose(name, r"teilen=.*fooby")
    else: report(name, False, f"{focus()} {texts()}")
browser("Firefox", "org.mozilla.firefox", "firefox.apk")

# Galerie: Google Fotos, wenn vorhanden, dazu direkt das Android-Menü
clear(); adb("push", "app/src/main/res/mipmap-xxxhdpi/ic_launcher.png", "/sdcard/Pictures/rezept.png")
sh("content call --uri content://media --method scan_volume --arg external_primary"); time.sleep(5)
ids = re.findall(r"_id=(\d+)", sh("content query --uri content://media/external/images/media --projection _id")); uri = f"content://media/external/images/media/{ids[-1]}"
photos = "com.google.android.apps.photos"
if photos in sh("pm list packages"):
    sh(f"am start -a android.intent.action.VIEW -d {uri} -t image/png --grant-read-uri-permission -p {photos}"); time.sleep(15); shot("fotos-1")
    for _ in range(4):
        if not tap("(?i)not now|skip|use without an account|allow all|allow|got it|continue|don.t allow", 1): break
    shot("fotos-2")
    if tap("(?i)share.*", 4): choose("Google Fotos", r"geteilt")
    else: report("Google Fotos", False, texts())

# Nochmals teilen, während Casserole noch offen ist: Text, dann ein Screenshot
clear(); sh(f"am start -n {P}/.MainActivity"); time.sleep(20)
for n in ("eins", "zwei"):
    sh(f"am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT 'https://fooby.ch/{n}' -n {P}/.MainActivity"); good, u = wait_for(n); shot("nochmals-" + n); report(f"Nochmals teilen bei offener App ({n})", good, u or f"{why} {focus()}")
sh("input keyevent 120"); time.sleep(2.5)
if tap("(?i)share( screenshot)?|teilen", 3): choose("Screenshot bei offener App", r"geteilt")
else: report("Screenshot bei offener App", False, texts())
print(cached())
print("\n".join([l for l in adb("logcat", "-d").splitlines() if re.search("TWALauncher|FATAL", l)][-25:]))
print("ERGEBNIS", sum(g for _, g in results), "von", len(results), [n for n, g in results if not g])
