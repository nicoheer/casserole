#!/bin/bash
# Baut casserole.apk mit den Ubuntu-Paketen aapt apksigner zipalign dalvik-exchange android-sdk-platform-23
# Aufruf: ANDROID_KEY_FILE=/pfad/ANDROID_KEY.txt android/build.sh public/casserole.apk
# Die Schlüsseldatei hat die Form passwort:base64 einer PKCS12-Datei und gehört nie ins Repo. PROBE=1 baut eine Testfassung.
set -euo pipefail
OUT=$(realpath -m "$1"); KEY=$(realpath "$ANDROID_KEY_FILE"); cd "$(dirname "$0")"
W=$(mktemp -d); trap 'rm -rf "$W"' EXIT; umask 077
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar; [ -z "${PROBE:-}" ] || DEBUG=--debug-mode
cut -d: -f1 "$KEY" | tr -d '\n' > "$W/pw"; cut -d: -f2- "$KEY" | base64 -d > "$W/key.p12"
mkdir "$W/gen" "$W/cls"
aapt package -f -m -J "$W/gen" -M AndroidManifest.xml -S res -I $JAR
javac -nowarn -source 8 -target 8 -bootclasspath $JAR -d "$W/cls" $(find src "$W/gen" -name '*.java') 2>&1 | grep -vE "^(Picked up|warning:|Note:|[0-9]+ warnings?)" || true
[ -f "$W/cls/io/github/nicoheer/casserole/MainActivity.class" ]
dalvik-exchange --dex --min-sdk-version=26 --output="$W/classes.dex" "$W/cls"
aapt package -f ${DEBUG:-} -0 arsc -M AndroidManifest.xml -S res -I $JAR -F "$W/a.apk"
(cd "$W" && aapt add a.apk classes.dex >/dev/null)
zipalign -f 4 "$W/a.apk" "$W/b.apk"
apksigner sign --ks "$W/key.p12" --ks-type PKCS12 --ks-pass "file:$W/pw" --v1-signing-enabled false --out "$W/c.apk" "$W/b.apk"
apksigner verify --print-certs "$W/c.apk" | grep SHA-256
install -m 644 "$W/c.apk" "$OUT"; echo "fertig: $OUT ($(stat -c%s "$OUT") Bytes)"
