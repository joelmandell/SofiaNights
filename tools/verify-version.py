#!/usr/bin/env python3
"""Fail release if source versions disagree or the signed APK metadata differs."""
import argparse
import pathlib
import re
import xml.etree.ElementTree as ET
ROOT=pathlib.Path(__file__).resolve().parents[1]
ap=argparse.ArgumentParser()
ap.add_argument('--badging',type=pathlib.Path)
args=ap.parse_args()
sh=(ROOT/'tools/build-apk.sh').read_text()
version=re.search(r'^VERSION="([^"]+)"$',sh,re.M).group(1)
code=re.search(r'^VERSION_CODE="([0-9]+)"$',sh,re.M).group(1)
manifest=ET.parse(ROOT/'android/AndroidManifest.xml').getroot()
ns='{http://schemas.android.com/apk/res/android}'
assert re.fullmatch(r'\d+\.\d+\.\d+(?:-beta\.[1-9]\d*)?',version),version
assert manifest.attrib[ns+'versionName']==version,'manifest version mismatch'
assert manifest.attrib[ns+'versionCode']==code,'manifest code mismatch'
main=(ROOT/'game/js/main.js').read_text()
assert re.search(r"\bversion:\s*['\"]"+re.escape(version)+r"['\"]",main),'game version mismatch'
if args.badging:
    line=args.badging.read_text().splitlines()[0]
    assert "name='"+manifest.attrib['package']+"'" in line,'APK package mismatch'
    assert "versionCode='"+code+"'" in line,'APK version code mismatch'
    assert "versionName='"+version+"'" in line,'APK version name mismatch'
print('Version verified:',version,'code',code)
