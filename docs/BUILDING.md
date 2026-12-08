# Building SofiaNights

The game itself needs no build step: `game/index.html` is the whole app. Only the
Android package is compiled, and it is compiled with the plain Android SDK
command-line tools — no Gradle, no Android Studio, no npm.

## Requirements

| Tool | Version used |
| --- | --- |
| JDK | 17 or 21 (`javac`, `keytool`) |
| Android SDK build-tools | 35.0.0 (`aapt2`, `d8`, `zipalign`, `apksigner`) |
| Android platform | `android-35` (`android.jar`) |
| Python (optional) | 3.11+ with Pillow and Playwright for icons/screenshots/tests |
| `rsvg-convert` (optional) | for regenerating the launcher icon from `tools/icon.svg` |

Set `ANDROID_HOME` to a directory that contains `build-tools/35.0.0` and
`platforms/android-35`. If it is unset the script falls back to
`/workspace/android-sdk`. `javac` and `keytool` must be on `PATH`; a JDK that
is only unpacked somewhere needs `JAVA_HOME` and `$JAVA_HOME/bin` on `PATH`.
`zip` is used when it is installed and Python's `zipfile` stands in when it is
not.

## One command

```bash
ANDROID_HOME=/path/to/android-sdk bash tools/build-apk.sh
```

Output: `dist/SofiaNights-1.0.0.apk`, signed and zipaligned.

## What the script does

1. Copies `game/` into `android/app/src/main/assets/www`.
2. `aapt2 compile` + `aapt2 link` — builds `resources.arsc`, the manifest, the
   adaptive launcher icon and packs the assets.
3. `javac` — compiles `MainActivity.java` and the generated `R.java` against
   `android.jar` (source/target 8).
4. `d8` — converts the class files to `classes.dex` (min API 23).
5. Adds `classes.dex` to the APK zip, then `zipalign -f 4`.
6. Creates `android/keystore/sofianights.jks` on first run (password
   `sofianights`) and signs with `apksigner` (v1 + v2 + v3 schemes).

## Version bumps

Change `VERSION` in `tools/build-apk.sh` **and** `android:versionCode` /
`android:versionName` in `android/AndroidManifest.xml`. Android refuses to install
an APK with a lower `versionCode` than the installed one.

## The Android shell

`MainActivity` is ~130 lines:

- One hardware-accelerated `WebView` loading `file:///android_asset/www/index.html`.
- `setTextZoom(100)` so system font scaling cannot break the HUD.
- Immersive full-screen mode, re-applied on window focus.
- `FLAG_KEEP_SCREEN_ON` while the game is open.
- The back button is forwarded to `SofiaNights.handleBack()` in JS; when the game
  has nothing to close, the app moves to the background instead of being killed.
- `onPause` calls `SofiaNights.save()`.
- No permissions are declared. The game never touches the network.

## Verifying a build

```bash
BT=$ANDROID_HOME/build-tools/35.0.0
$BT/aapt2 dump badging dist/SofiaNights-1.0.0.apk | head
$BT/apksigner verify --print-certs dist/SofiaNights-1.0.0.apk
unzip -l dist/SofiaNights-1.0.0.apk | grep assets/www | wc -l   # 26 files
```

Gameplay can be exercised without a device:

```bash
python3 tools/test-game.py     # 40 assertions: economy, placement, save/load, UI
```

## Regenerating art and screenshots

```bash
python3 tools/make-icon.py    # tools/icon.svg, docs/icon.png and every mipmap density
python3 tools/capture.py      # docs/screenshots/*
```

`tools/make-icon.py` draws the launcher icon (a Kazanlak oil rose) as SVG and
renders it with headless Chromium, so no ImageMagick or Pillow is needed.

`tools/capture.py` drives the real game in Chromium at 390×844 (portrait) and
1200×640 (landmark gallery), builds a curated city through the game's own API and
captures the screenshots used in the README.

## Troubleshooting

**`javac: cannot find symbol LambdaMetafactory`** — lambdas need `java.lang.invoke`,
which is stripped from `android.jar`. Use anonymous classes (as `MainActivity` does)
or compile with `--release 8` and a full JDK classpath.

**`zip error: Nothing to do`** — `d8` did not produce `classes.dex`; check the
javac step above it.

**Install fails with `INSTALL_FAILED_UPDATE_INCOMPATIBLE`** — the device has a build
signed with a different key. Uninstall the old app first, or keep using the bundled
keystore.

**Play Protect warning** — expected for a self-signed APK distributed outside Play.
Choose "Install anyway".
