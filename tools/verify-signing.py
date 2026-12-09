#!/usr/bin/env python3
"""Verify Android signing identity against the previous published release.
The SHA-256 pin identifies the public signing certificate, not a private key."""
import pathlib
import re
import sys
ROOT=pathlib.Path(__file__).resolve().parents[1]
expected=(ROOT/'android/signing-certificate.sha256').read_text().strip().lower()
actual=re.findall(r'^Signer #\d+ certificate SHA-256 digest:\s*([0-9a-fA-F]{64})\s*$',pathlib.Path(sys.argv[1]).read_text(),re.M)
if not re.fullmatch(r'[0-9a-f]{64}',expected) or [a.lower() for a in actual]!=[expected]:
    raise SystemExit('APK signing certificate differs from trusted release identity')
print('Signing identity matches v3.26.0 certificate')
