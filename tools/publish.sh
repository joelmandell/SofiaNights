#!/usr/bin/env bash
# Push the repository and publish the APK as a GitHub release asset.
# Requires an authenticated `gh` CLI (or GITHUB_TOKEN) with repo scope.
set -euo pipefail

REPO="${REPO:-joelmandell/SofiaNights}"
VERSION="$(sed -n 's/^VERSION="\(.*\)"$/\1/p' tools/build-apk.sh | head -1)"
APK="dist/SofiaNights-${VERSION}.apk"

cd "$(dirname "$0")/.."

[ -f "$APK" ] || { echo "missing $APK — run tools/build-apk.sh first"; exit 1; }

if ! gh repo view "$REPO" >/dev/null 2>&1; then
  echo "==> creating $REPO"
  gh repo create "$REPO" --public \
    --description "SofiaNights — an isometric city-builder set in Sofia, Bulgaria." \
    --source=. --remote=origin --push
else
  echo "==> $REPO exists"
  git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/${REPO}.git"
  git push -u origin HEAD
fi

if gh release view "v${VERSION}" --repo "$REPO" >/dev/null 2>&1; then
  echo "==> release v${VERSION} exists, uploading asset"
  gh release upload "v${VERSION}" "$APK" --repo "$REPO" --clobber
else
  echo "==> creating release v${VERSION}"
  gh release create "v${VERSION}" "$APK#SofiaNights ${VERSION} (Android APK)" \
    --repo "$REPO" \
    --title "SofiaNights ${VERSION}" \
    --notes "Android build of SofiaNights.

Download \`SofiaNights-${VERSION}.apk\` and install it on Android 6.0 or newer.
You may need to allow installation from unknown sources; the APK is signed with a
self-signed key, so Play Protect will ask for confirmation.

The game runs offline. With a connection it also reads two public feeds — the
Sofia weather from Open-Meteo and the operator's live tram positions from
gtfs.sofiatraffic.bg (CC-BY-4.0) — and both fall back to the game's own sky and
timetable when they cannot be reached."
fi

echo "==> done: https://github.com/${REPO}/releases/tag/v${VERSION}"
