# Desktop ZIPs

Extract the entire ZIP and follow the enclosed [launch instructions](../tools/desktop/README.txt).
The game runs locally in a separate sandboxed Electron window. The desktop profile
stores saves under the operating system's application data directory. Moving the
extracted folder keeps this profile intact. Browser and Android saves remain separate.
The host denies device permissions. Live weather and transit depend on network availability
and browser permissions. Assets and fallback simulation work offline.

## Building and testing

Use Python 3.11 or later, Git and curl. Work from a committed revision.
The builder reads the game, launcher and version files from HEAD, checks the Android
version metadata and verifies [Electron](https://github.com/electron/electron/releases/tag/v45.7.0)
against per-platform SHA-256 values before extraction. No npm install is required.
The runtime cache is in `dist/desktop-cache`. Allow at least 2 GiB free per build.

```sh
python tools/desktop/build.py linux-x64
python -m pip install playwright==1.51.0
python tools/desktop/test.py linux-x64
```

Substitute `windows-x64`, `macos-arm64` or `macos-x64` for other hosts.
Build Mac packages on macOS for ad hoc signing and verification. They lack Apple
notarization. Windows builds lack Authenticode signing. Operating systems can block
these downloads. Linux requires Chromium sandbox support. The hosted Linux test
configures the sandbox helper only in its disposable extraction.

Outputs in `dist/desktop` include `SofiaNights-<version>-<target>.zip`, its
`.sha256` file and native test screenshots. Each ZIP contains the source commit
in `source.txt`. The test checks every game blob against Git, starts the extracted
game offline with an isolated profile, loads model and audio assets, advances a turn,
saves, relocates the installation, restarts and checks the save. It exercises walking
when WebGL is available. Review screenshots before publishing. Pass `--archive-only`
for archive integrity checks on a different architecture, and `--revision SHA` when
testing a prior build.

Run [Desktop ZIPs](../.github/workflows/desktop-build.yml) manually or push a
`desktop-build-*` tag pointing at the desired commit. The workflow retains four
independent artifact bundles for seven days. It does not publish releases.
