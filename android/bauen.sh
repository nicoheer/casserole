#!/bin/bash
# Baut das unterschriebene APK nach $1. ANDROID_KEY hat die Form passwort:base64 einer PKCS12-Datei.
set -euo pipefail
cd "$(dirname "$0")"
KEY_FILE=$(mktemp); trap 'rm -f "$KEY_FILE"' EXIT
export KEY_FILE KEY_PASSWORD="${ANDROID_KEY%%:*}"
printf %s "${ANDROID_KEY#*:}" | base64 -d > "$KEY_FILE"
gradle --no-daemon -q assembleRelease
cp app/build/outputs/apk/release/app-release.apk "$1"
"$(ls -d "$ANDROID_HOME"/build-tools/3[0-9]* | sort -V | tail -1)/apksigner" verify --print-certs "$1" | grep SHA-256
