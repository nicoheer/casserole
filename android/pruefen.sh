#!/bin/bash
# Läuft auf dem simulierten Handy bei GitHub: installieren, starten, Text und Bild teilen
set -x
P=io.github.nicoheer.casserole; mkdir -p shots
shot() { adb exec-out screencap -p > "shots/$1.png"; }
page() { adb forward tcp:9222 localabstract:chrome_devtools_remote >/dev/null; curl -s http://localhost:9222/json | tee "shots/$1.json" | grep '"url"'; }
adb root; sleep 3; adb wait-for-device
adb install -r app/build/outputs/apk/probe/app-probe.apk
adb shell "echo 'chrome --disable-fre --no-first-run --no-default-browser-check --remote-allow-origins=* --disable-digital-asset-link-verification-for-url=https://nicoheer.github.io' > /data/local/tmp/chrome-command-line"
adb shell am set-debug-app --persistent com.android.chrome
adb shell dumpsys package com.android.chrome | grep versionName | head -1
echo "== Im Teilen-Menü"
for t in text/plain image/png; do adb shell cmd package query-activities --brief -a android.intent.action.SEND -t $t | grep $P; done
adb shell cmd package query-activities --brief -a android.intent.action.SEND_MULTIPLE -t image/jpeg | grep $P
echo "== Start"
adb shell am start -W -n $P/.MainActivity; sleep 45; shot 1-start; page 1
echo "== Link teilen"
adb shell am start -W -a android.intent.action.SEND -t text/plain --es android.intent.extra.SUBJECT Suppe --es android.intent.extra.TEXT "https://fooby.ch/suppe?a=1" -n $P/.MainActivity; sleep 12; shot 2-link; page 2
echo "== Bild teilen"
adb push app/src/main/res/mipmap-xxxhdpi/ic_launcher.png /sdcard/Pictures/probe.png
adb shell content call --uri content://media --method scan_volume --arg external_primary; sleep 5
ID=$(adb shell content query --uri content://media/external/images/media --projection _id | tail -1 | sed 's/.*_id=//' | tr -d '\r'); echo "Bild $ID"
adb shell am start -W -a android.intent.action.SEND -t image/png --eu android.intent.extra.STREAM content://media/external/images/media/$ID --grant-read-uri-permission -n $P/.MainActivity; sleep 15; shot 3-bild; page 3
node devtools.mjs | tee shots/geteilt.txt
adb logcat -d | grep -iE "TWALauncher|casserole|TwaSharing" | tail -40 > shots/log.txt
