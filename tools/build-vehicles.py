#!/usr/bin/env python3
"""Restartable data-driven production batch for the Phase 2 vehicle bodies."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import struct
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CATALOGUE = ROOT / "tools" / "cars" / "catalogue.json"
BLENDER = Path(os.environ.get("BLENDER", "/workspace/blender/blender"))
BUILDER = ROOT / "tools" / "cars" / "vehicle.py"
EXPORTER = ROOT / "tools" / "actor_export.py"
MAX_TRIANGLES = 3000


def digest(*paths: Path) -> str:
    h = hashlib.sha256()
    for path in paths:
        h.update(path.read_bytes())
    return h.hexdigest()


def read_glb(path: Path) -> dict:
    data = path.read_bytes()
    if len(data) < 20 or data[:4] != b"glTF" or struct.unpack_from("<I", data, 4)[0] != 2:
        raise ValueError("not a glb 2.0 file")
    total = struct.unpack_from("<I", data, 8)[0]
    if total != len(data):
        raise ValueError("glb length mismatch")
    pos, doc = 12, None
    while pos < total:
        length, kind = struct.unpack_from("<II", data, pos)
        if length % 4 or pos + 8 + length > total:
            raise ValueError("invalid chunk")
        body = data[pos + 8 : pos + 8 + length]
        if kind == 0x4E4F534A:
            doc = json.loads(body.decode("utf-8"))
        pos += 8 + length
    if not doc:
        raise ValueError("missing json")
    return doc


def validate(path: Path) -> dict:
    doc = read_glb(path)
    if doc.get("skins"):
        raise ValueError("vehicle must be static")
    prim = doc["meshes"][0]["primitives"][0]
    if prim.get("targets"):
        raise ValueError("vehicle must not carry morph targets")
    attrs = prim["attributes"]
    for key in ("POSITION", "NORMAL", "COLOR_0"):
        if key not in attrs:
            raise ValueError("missing " + key)
    tris = doc["accessors"][prim["indices"]]["count"] // 3 if "indices" in prim else doc["accessors"][attrs["POSITION"]]["count"] // 3
    if not (1 <= tris <= MAX_TRIANGLES):
        raise ValueError("triangle count outside budget: %d" % tris)
    return {"triangles": tris, "bytes": path.stat().st_size}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--catalogue", default=str(CATALOGUE))
    ap.add_argument("--out", required=True)
    ap.add_argument("--only", action="append", default=[])
    ap.add_argument("--blender", default=str(BLENDER))
    args = ap.parse_args()
    catalogue_path = Path(args.catalogue)
    catalogue = json.loads(catalogue_path.read_text())
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    exporter_hash = digest(BUILDER, EXPORTER, catalogue_path)
    meta_path = out / "build-meta.json"
    meta = json.loads(meta_path.read_text()) if meta_path.exists() else {}
    report = {"catalogue": str(catalogue_path), "exporterHash": exporter_hash, "results": {}}
    wanted = set(args.only)
    failures = 0
    for entry in catalogue["vehicles"]:
        actor_id = entry["id"]
        if wanted and actor_id not in wanted:
            continue
        target = out / (actor_id + ".glb")
        previous = meta.get(actor_id, {})
        if target.exists() and previous.get("hash") == exporter_hash:
            try:
                report["results"][actor_id] = {"status": "skipped", **validate(target)}
                continue
            except Exception:
                pass
        tmp = out / (actor_id + ".tmp.glb")
        env = os.environ.copy()
        env.update({
            "VEHICLE_PROFILE": actor_id,
            "VEHICLE_CATALOGUE": str(catalogue_path),
            "SN_ACTOR_GLB": str(tmp),
        })
        command = [args.blender, "-b", "--python", str(BUILDER), "--", str(out / (actor_id + "-preview")), entry["model"]]
        print("BUILD", actor_id, flush=True)
        proc = subprocess.run(command, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        log_path = out / (actor_id + ".log")
        log_path.write_text(proc.stdout)
        if proc.returncode != 0 or not tmp.exists():
            failures += 1
            report["results"][actor_id] = {"status": "failed", "exit": proc.returncode, "log": str(log_path)}
            print("FAILED", actor_id, proc.returncode, flush=True)
            continue
        try:
            info = validate(tmp)
            tmp.replace(target)
            meta[actor_id] = {"hash": exporter_hash, **info}
            report["results"][actor_id] = {"status": "built", **info}
            print("OK", actor_id, info, flush=True)
        except Exception as exc:
            failures += 1
            report["results"][actor_id] = {"status": "invalid", "error": str(exc), "log": str(log_path)}
            print("INVALID", actor_id, exc, flush=True)
    meta_path.write_text(json.dumps(meta, indent=2) + "\n")
    (out / "build-report.json").write_text(json.dumps(report, indent=2) + "\n")
    print("REPORT", out / "build-report.json", "failures", failures)
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
