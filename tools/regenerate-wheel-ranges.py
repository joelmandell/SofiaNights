#!/usr/bin/env python3
"""Rebuild SHA-bound wheel spans from the Blender vehicle source objects.

Usage: python3 tools/regenerate-wheel-ranges.py car-a.glb car-b.glb
The exported GLB must byte-match the corresponding installed production asset.
"""
import hashlib
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CATALOGUE = ROOT / 'tools/cars/catalogue.json'
ASSETS = ROOT / 'game/assets/actors'
METADATA = ROOT / 'game/js/wheel-ranges.js'
PREFIX = 'globalThis.SofiaWheelRangeMetadata='


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def record_from_capture(profile, capture, asset_sha):
    bounds = capture['bounds']
    minimum, maximum = bounds['min'], bounds['max']
    half = [(maximum[i] - minimum[i]) / 2 for i in range(3)]
    middle = [(maximum[i] + minimum[i]) / 2 for i in range(3)]
    objects = {o['name']: o for o in capture['objects']}
    tram = profile.startswith('tram-')
    prefix = 'tram_wheel' if tram else 'tyre'
    wheel_names = [name for name in objects if name.split('.')[0] == prefix]
    expected = 8 if tram or profile.endswith('-truck') else 4
    if len(wheel_names) != expected:
        raise ValueError(f'{profile}: expected {expected} wheels, found {len(wheel_names)}')
    groups = []
    for tyre_name in wheel_names:
        suffix = tyre_name[len(prefix):]
        names = [tyre_name] if tram else ['hub' + suffix, 'rim' + suffix, tyre_name]
        if any(name not in objects for name in names):
            raise ValueError(f'{profile}: incomplete wheel objects {names}')
        tyre = objects[tyre_name]
        center = [(lo + hi) / 2 for lo, hi in zip(tyre['min'], tyre['max'])]
        groups.append({
            'center': [(center[0] - middle[0]) / half[0],
                       (center[1] - minimum[1]) / (maximum[1] - minimum[1]),
                       (center[2] - middle[2]) / half[2]],
            'radiusNormY': max(abs(tyre['min'][1] - center[1]), abs(tyre['max'][1] - center[1])) / (maximum[1] - minimum[1]),
            'radiusNormZ': max(abs(tyre['min'][2] - center[2]), abs(tyre['max'][2] - center[2])) / half[2],
            'axis': 'x',
            'ranges': sorted(({'startVertex': objects[name]['startVertex'],
                               'vertexCount': objects[name]['vertexCount']} for name in names),
                             key=lambda r: r['startVertex']),
        })
    return {'profile': profile, 'sha256': asset_sha,
            'triangleCount': capture['triangleCount'], 'groups': groups}


def main():
    wanted = set(sys.argv[1:])
    if not wanted:
        raise SystemExit('Pass one or more installed .glb filenames')
    metadata_text = METADATA.read_text()
    if not metadata_text.startswith(PREFIX):
        raise SystemExit('Unexpected wheel metadata format')
    metadata = json.loads(metadata_text[len(PREFIX):].rstrip().removesuffix(';'))
    catalogue = json.loads(CATALOGUE.read_text())
    by_file = {v['id'] + '.glb': v for v in catalogue['vehicles']}
    missing = wanted - by_file.keys()
    if missing:
        raise SystemExit('Unknown vehicle files: ' + ', '.join(sorted(missing)))
    with tempfile.TemporaryDirectory(prefix='sofia-wheel-ranges-') as tmp:
        tmp = Path(tmp)
        for filename in sorted(wanted):
            entry = by_file[filename]
            profile_id = entry['id']
            asset = ASSETS / filename
            glb = tmp / filename
            capture_path = tmp / (filename + '.json')
            env = os.environ.copy()
            env.update(VEHICLE_PROFILE=profile_id, VEHICLE_CATALOGUE=str(CATALOGUE),
                       SN_ACTOR_GLB=str(glb), SN_WHEEL_RANGES_OUT=str(capture_path))
            subprocess.run(['blender', '-b', '-t', '2', '--python-exit-code', '1', '--python', str(ROOT / 'tools/cars/vehicle.py'),
                            '--', str(tmp / 'out'), entry['model']], cwd=ROOT, env=env, check=True)
            if sha(glb) != sha(asset):
                raise SystemExit(f'{filename}: Blender output differs from installed asset; refusing metadata update')
            record = record_from_capture(profile_id, json.loads(capture_path.read_text()), sha(asset))
            metadata['entries'][filename] = record
            print(f"{filename}: {record['triangleCount']} triangles, {sum(len(g['ranges']) for g in record['groups'])} wheel spans, SHA verified")
    metadata['entries'] = dict(sorted(metadata['entries'].items()))
    METADATA.write_text(PREFIX + json.dumps(metadata, separators=(',', ':')) + ';\n')


if __name__ == '__main__':
    main()
