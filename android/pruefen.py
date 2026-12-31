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
def devtools(expr):
    """Fragt die Seite in der Casserole-App"""
    global why
    pid = sh(f"pidof {P}")
    if not pid: why = "App läuft nicht"; return None
    adb("forward", "tcp:9222", f"localabstract:webview_devtools_remote_{pid.split()[0]}")
    r = subprocess.run(["node", "devtools.mjs", expr], capture_output=True, text=True, timeout=60); why = (r.stdout + r.stderr).strip()[-300:]
    try: return json.loads(r.stdout)
    except ValueError: return None
STAND = "const a=CasseroleAndroid,n=a.sharedImages();({url:location.href,text:a.sharedText(),bilder:n,erstes:n?a.sharedImage(0).slice(0,16)+a.sharedImage(0).length:''})"
def report(name, good, extra=""):
    results.append((name, good)); print(("ok   " if good else "FEHLT ") + name, extra, flush=True)
def wait_for(rx, secs=30):
    """rx muss im geteilten Text vorkommen, oder bei BILD ein lesbares Bild da sein"""
    r = None
    for i in range(secs // 2):
        if i % 4 == 1: tap("(?i)no thanks|wait|not now|just once", 1)
        r = devtools(STAND)
        if r and "geteilt" in r["url"] and (r["bilder"] and re.match("image/(png|jpeg|webp),", r["erstes"]) if rx == BILD else re.search(rx, r["text"])): return True, r
        time.sleep(2)
    return False, r
BILD = "BILD"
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
print(adb("install", "-r", "probe.apk"))
sh("echo 'chrome --disable-fre --no-first-run --no-default-browser-check --remote-allow-origins=* --disable-digital-asset-link-verification-for-url=https://nicoheer.github.io' > /data/local/tmp/chrome-command-line")
sh("am set-debug-app --persistent com.android.chrome"); sh("settings put global hide_error_dialogs 1"); sh("settings put global development_settings_enabled 1"); sh("settings put global adb_enabled 1"); sh("pm grant com.android.chrome android.permission.POST_NOTIFICATIONS"); time.sleep(20)
print("Flags", sh("ls -lZ /data/local/tmp/chrome-command-line; cat /data/local/tmp/chrome-command-line; whoami"))
print("Chrome", sh("dumpsys package com.android.chrome | grep versionName | head -1"))
print("Apps", sh("pm list packages | grep -E 'photos|documentsui|gallery|chrome|browser|gm$|messaging'"))
for a, t in (("SEND", "text/plain"), ("SEND", "image/png"), ("SEND", "image/jpeg"), ("SEND_MULTIPLE", "image/*")):
    report(f"Angemeldet für {a} {t}", P in sh(f"cmd package query-activities --brief -a android.intent.action.{a} -t '{t}'"))

def log(n=60):
    lines = [l for l in adb("logcat", "-d", "-v", "brief").splitlines() if re.search(r"nicoheer|FATAL|Caused by|AndroidRuntime|chromium.*(CONSOLE|ERROR)", l) and "uiautomator" not in l]
    print("PROTOKOLL\n" + "\n".join("L " + l[:230] for l in lines[-n:]), flush=True)
adb("logcat", "-c"); print(sh(f"am start -W -n {P}/.MainActivity"))
for _ in range(20):
    r = devtools("({url:location.href,titel:document.title,text:document.body.innerText.slice(0,200),h:innerHeight,b:innerWidth,sw:!!navigator.serviceWorker?.controller})")
    if r and "Anmelden" in r["text"]: break
    time.sleep(3)
shot("1-start"); report("App startet und zeigt Casserole", bool(r and "Anmelden" in r["text"]), r or f"{why} {focus()}")
if not results[-1][1]: log(); raise SystemExit("App startet nicht")

# Instagram, Fooby-App und andere geben Text mit Link weiter. Das Menü ist das von Android.
def implicit(name, extras, mime, rx):
    clear(); print(sh(f"am start -a android.intent.action.SEND -t {mime} {extras}").splitlines()[-1:]); choose(name, rx)
implicit("Instagram-Link", f"--es android.intent.extra.TEXT '{INSTA}'", "text/plain", r"www\.instagram\.com/reel")
implicit("Fooby-App-Text", f"--es android.intent.extra.SUBJECT 'Geschnetzeltes' --es android.intent.extra.TEXT 'Schau dir dieses Rezept an: {REZEPT}'", "text/plain", r"fooby\.ch")

# Echter Screenshot, dann «Teilen» in der Vorschau
clear(); sh(f"am start -a android.intent.action.VIEW -d {REZEPT} -n com.android.chrome/com.google.android.apps.chrome.Main"); time.sleep(20); shot("fooby-chrome")
sh("input keyevent 120"); time.sleep(2.5); shot("screenshot-vorschau")
if tap("(?i)share( screenshot)?|teilen", 3): choose("Screenshot teilen", BILD)
else: report("Screenshot teilen", False, texts())

# Chrome: Menü, Teilen
clear(); sh(f"am start -a android.intent.action.VIEW -d {REZEPT} -n com.android.chrome/com.google.android.apps.chrome.Main"); time.sleep(12); tap("(?i)no thanks", 2)
sh("input keyevent 82"); time.sleep(2); shot("chrome-menu")
print("Chrome-Menü", focus(), [t for t in texts() if len(t) < 30][-45:])
if tap("(?i)share(…|\\.\\.\\.)", 3):
    time.sleep(2); shot("chrome-teilen"); print("Chrome-Teilen", [t for t in texts() if len(t) < 30][:40])
    if not any(n.get("text") == "Casserole" for n in nodes()): tap("(?i)more|mehr", 3, last=True)
    choose("Chrome auf fooby.ch", r"fooby\.ch")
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
        choose(name, r"fooby\.ch")
    else: report(name, False, f"{focus()} {texts()}")
browser("Firefox", "org.mozilla.firefox", "firefox.apk")

# Galerie: Google Fotos, wenn vorhanden, dazu direkt das Android-Menü
clear(); adb("push", "res/mipmap-xxxhdpi-v4/ic_launcher.png", "/sdcard/Pictures/rezept.png")
sh("content call --uri content://media --method scan_volume --arg external_primary"); time.sleep(5)
ids = re.findall(r"_id=(\d+)", sh("content query --uri content://media/external/images/media --projection _id")); uri = f"content://media/external/images/media/{ids[-1]}"
photos = "com.google.android.apps.photos"
if photos in sh("pm list packages"):
    sh(f"am start -a android.intent.action.VIEW -d {uri} -t image/png --grant-read-uri-permission -p {photos}"); time.sleep(15); shot("fotos-1")
    for _ in range(4):
        if not tap("(?i)not now|skip|use without an account|allow all|allow|got it|continue|don.t allow", 1): break
    shot("fotos-2")
    if tap("(?i)share.*", 4): choose("Google Fotos", BILD)
    else: report("Google Fotos", False, texts())

# Nochmals teilen, während Casserole noch offen ist: Text, dann ein Screenshot
clear(); sh(f"am start -n {P}/.MainActivity"); time.sleep(15)
for n in ("eins", "zwei"):
    sh(f"am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT 'https://fooby.ch/{n}' -n {P}/.MainActivity"); good, u = wait_for(n); shot("nochmals-" + n); report(f"Nochmals teilen bei offener App ({n})", good, u or why)
sh("input keyevent 120"); time.sleep(2.5)
if tap("(?i)share( screenshot)?|teilen", 3): choose("Screenshot bei offener App", BILD)
else: report("Screenshot bei offener App", False, texts())

# Was die Seite in der App braucht
r = devtools("const a=CasseroleAndroid;({ok:a.saveStart('Prüf mein PDF.pdf','application/pdf')&&a.saveChunk(btoa('%PDF-1.4 probe'))&&a.saveEnd(false)})"); time.sleep(1)
report("Speichern in Downloads", bool(r and r["ok"]) and "Prüf mein PDF.pdf" in sh("ls /sdcard/Download"), f"{r} {sh('ls /sdcard/Download')}")
devtools("setTimeout(()=>navigator.mediaDevices.getUserMedia({video:true}).then(s=>{window.k=s.getVideoTracks()[0].readyState},e=>{window.k=e.name}));({})"); time.sleep(3); shot("kamera")
tap("(?i)while using the app|only this time", 3); time.sleep(3); r = devtools("({k:window.k})"); report("Kamera nach Erlaubnis", bool(r and r["k"] == "live"), r)
devtools("location.hash='#/konto';history.replaceState({idx:0},'');({})"); sh("input keyevent 4"); time.sleep(0.6); shot("schluss"); time.sleep(3); report("Zurück-Taste schiebt die App in den Hintergrund", P not in focus(), focus())
sh(f"am start -n {P}/.MainActivity"); time.sleep(3); r = devtools("({url:location.href})"); report("Danach steht sie noch da, ohne altes Geteiltes", bool(r and "geteilt" not in r["url"]), r)
r = devtools("({ok:CasseroleAndroid.share('Hallo https://nicoheer.github.io/casserole/')})"); time.sleep(3); report("Einladung verschicken öffnet das Android-Menü", bool(r and r["ok"]) and P not in focus(), focus()); shot("verschicken"); home()
sh(f"am start -n {P}/.MainActivity"); time.sleep(2)
devtools("(()=>{const a=document.createElement('a');a.href='https://fooby.ch/';a.target='_blank';document.body.append(a);setTimeout(()=>a.click(),500)})();({})"); time.sleep(6); report("Fremder Link öffnet den Browser", "chrome" in focus() or "Resolver" in focus() or "firefox" in focus(), focus())
# Speichern, dann zurück in die App, aus der geteilt wurde. Ohne Konto geht das auch hier.
clear(); sh(f"am start -n {P}/.MainActivity"); time.sleep(12)
devtools("localStorage.setItem('casserole.einfuehrung','gesehen');setTimeout(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Ohne Konto')).click());({})"); time.sleep(8)
r = devtools("({text:document.body.innerText.slice(0,300)})"); report("Ohne Konto gestartet", bool(r and "Topf" in r["text"]), r or why); home()
sh(f"am start -a android.intent.action.VIEW -d {REZEPT} -n com.android.chrome/com.google.android.apps.chrome.Main"); time.sleep(10); print("Davor", focus())
sh(f"am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT '{REZEPT}' -n {P}/.MainActivity"); time.sleep(6)
SPEICHERN = "(()=>{const n=document.querySelector('#title')??document.querySelector('input.title,form input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(n,'Probe');n.dispatchEvent(new Event('input',{bubbles:true}));setTimeout(()=>document.querySelector('[aria-label=\"Rezept speichern\"]').click(),300)})();({url:location.href})"
r = devtools(SPEICHERN); time.sleep(1); shot("film"); time.sleep(4); shot("wieder-chrome"); report("Nach dem Speichern wieder in Chrome", "chrome" in focus(), f"{r} {why} {focus()}")
sh(f"am start -n {P}/.MainActivity"); time.sleep(3); r = devtools("({url:location.href,film:!!document.querySelector('#start'),text:document.querySelector('h1')?.innerText})"); report("Das Rezept ist gespeichert, der Film weg", bool(r and "/rezept/" in r["url"] and not r["film"] and r["text"] == "Probe"), r)
def zurueck(name, paket, weg):
    """Über das Teilen-Menü einer echten App zu Casserole, speichern, und wieder in dieser App landen"""
    clear(); sh(f"am force-stop {paket}"); sh(f"am start -a android.intent.action.VIEW -d {REZEPT} -p {paket}"); time.sleep(15)
    if not weg(): return report(name, False, f"kein Teilen {texts()}")
    time.sleep(2)
    if not any(n.get("text") == "Casserole" for n in nodes()): tap("(?i)more|mehr", 2, last=True)
    if not tap("(Share with )?Casserole", 4): return report(name, False, f"nicht im Menü {texts()}")
    time.sleep(8); print(name, "Aufgaben", sh("dumpsys activity activities | grep -E '^ *\\* Task\\{|topResumedActivity' | head -8"))
    r = devtools(SPEICHERN); time.sleep(5); shot(name); f = focus(); report(name, paket in f, f"{r} {why[:80]} {f}")
def chrome_teilen(): sh("input keyevent 82"); time.sleep(2); return tap("(?i)share(…|\\.\\.\\.)", 3)
def firefox_teilen(): return tap("(?i)(menu|more options|main menu)", 4) and tap("(?i)share.*", 4)
zurueck("Aus Chrome geteilt, gespeichert, zurück", "com.android.chrome", chrome_teilen)
if os.path.exists("firefox.apk"): zurueck("Aus Firefox geteilt, gespeichert, zurück", "org.mozilla.firefox", firefox_teilen)

# Von Fassung 1 auf die neuste, wie bei den Leuten: Knopf unter Konto, Browser lädt, darüber installieren
if os.path.exists("fassung1.apk"):
    adb("uninstall", P); print(adb("install", "fassung1.apk")); clear(); sh(f"am start -n {P}/.MainActivity"); time.sleep(12)
    tap("Ohne Konto starten", 6); time.sleep(6); tap("(?i)überspringen", 3); shot("fassung1"); tap("Konto", 4); time.sleep(2); shot("fassung1-konto")
    good = tap("Neue Fassung der Android-App herunterladen|Herunterladen", 5); time.sleep(8); shot("fassung1-laden"); tap("(?i)download anyway|download|ok", 2); time.sleep(8)
    report("Fassung 1 lädt die neue über den Browser", good and "casserole" in sh("ls /sdcard/Download").lower(), f"{focus()} {sh('ls /sdcard/Download')} {texts()[:25]}")
    out = adb("install", "-r", "../public/casserole.apk"); sh(f"am start -n {P}/.MainActivity"); time.sleep(10); t = texts(); shot("fassung2")
    report("Neue Fassung lässt sich darüber installieren, nichts verloren", "Success" in out and any("Kochbücher" in x for x in t), f"{out} {t[:12]}")
log(12)
print("ERGEBNIS", sum(g for _, g in results), "von", len(results), [n for n, g in results if not g])
