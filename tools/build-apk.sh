#!/usr/bin/env bash
# Build a signed SofiaNights APK with the Android SDK command-line tools.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SDK="${ANDROID_HOME:-/workspace/android-sdk}"
BT="$SDK/build-tools/35.0.0"
PLATFORM="$SDK/platforms/android-35/android.jar"
OUT="$ROOT/build"
DIST="$ROOT/dist"
VERSION="3.28.0-beta.13"
VERSION_CODE="67"
APK="SofiaNights-$VERSION.apk"

if [ ! -x "$BT/aapt2" ]; then
  echo "Android build-tools not found at $BT" >&2
  exit 1
fi

echo "==> staging web assets"
rm -rf "$ROOT/android/app/src/main/assets"
mkdir -p "$ROOT/android/app/src/main/assets"
cp -R "$ROOT/game" "$ROOT/android/app/src/main/assets/www"

echo "==> compiling resources"
rm -rf "$OUT"
mkdir -p "$OUT/gen" "$OUT/classes" "$OUT/dex" "$DIST"
# aapt2's --version-* flags lose against attributes written in the manifest,
# so stamp the numbers into a copy of it instead
MANIFEST="$OUT/AndroidManifest.xml"
sed -e "s/android:versionCode=\"[0-9]*\"/android:versionCode=\"$VERSION_CODE\"/" \
    -e "s/android:versionName=\"[^\"]*\"/android:versionName=\"$VERSION\"/" \
    "$ROOT/android/AndroidManifest.xml" > "$MANIFEST"
"$BT/aapt2" compile --dir "$ROOT/android/res" -o "$OUT/res.zip"
"$BT/aapt2" link \
  -o "$OUT/base.apk" \
  -I "$PLATFORM" \
  --manifest "$MANIFEST" \
  -R "$OUT/res.zip" \
  --java "$OUT/gen" \
  -A "$ROOT/android/app/src/main/assets" \
  --min-sdk-version 23 \
  --target-sdk-version 35 \
  --version-code "$VERSION_CODE" \
  --version-name "$VERSION" \
  --auto-add-overlay

echo "==> compiling java"
find "$ROOT/android/app/src/main/java" "$OUT/gen" -name '*.java' > "$OUT/sources.txt"
if ! javac -source 8 -target 8 -encoding UTF-8 -bootclasspath "$PLATFORM" \
  -d "$OUT/classes" @"$OUT/sources.txt" > "$OUT/javac.log" 2>&1; then
  cat "$OUT/javac.log" >&2
  exit 1
fi
grep -v -e 'bootstrap class path' -e 'obsolete' -e 'Xlint' -e '^[0-9]* warning' "$OUT/javac.log" || true

echo "==> dexing"
find "$OUT/classes" -name '*.class' > "$OUT/classes.txt"
"$BT/d8" --lib "$PLATFORM" --release --min-api 23 --output "$OUT/dex" @"$OUT/classes.txt"

echo "==> packaging"
if command -v zip >/dev/null 2>&1; then
  (cd "$OUT/dex" && zip -q -X "$OUT/base.apk" classes.dex)
else
  # a machine without zip: the APK is a zip, and python can add a member
  python3 - "$OUT/base.apk" "$OUT/dex/classes.dex" <<'PYEOF'
import sys, zipfile
with zipfile.ZipFile(sys.argv[1], "a", zipfile.ZIP_DEFLATED) as z:
    z.write(sys.argv[2], "classes.dex")
PYEOF
fi
"$BT/zipalign" -f 4 "$OUT/base.apk" "$OUT/aligned.apk"

echo "==> signing"
KS="$ROOT/android/keystore/sofianights.jks"
if [ ! -f "$KS" ]; then
  mkdir -p "$(dirname "$KS")"
  keytool -genkeypair -v -keystore "$KS" -alias sofianights \
    -keyalg RSA -keysize 2048 -validity 10950 \
    -storepass sofianights -keypass sofianights \
    -dname "CN=SofiaNights, OU=Game, O=SofiaNights, L=Sofia, C=BG" >/dev/null 2>&1
  echo "created $KS"
fi
"$BT/apksigner" sign --ks "$KS" --ks-key-alias sofianights \
  --ks-pass pass:sofianights --key-pass pass:sofianights \
  --out "$DIST/$APK" "$OUT/aligned.apk"

"$BT/apksigner" verify --print-certs "$DIST/$APK" | head -5
ls -lh "$DIST/$APK"
echo "==> done: $DIST/$APK"
