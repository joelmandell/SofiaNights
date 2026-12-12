#!/usr/bin/env python3
"""Restartable, data-driven production batch for the Phase 2 pedestrians.

Each catalogue ID is exported in its own Blender process. Output is written to
a temporary file and renamed only after the GLB validates. A successful file
is skipped only when the catalogue entry and exporter hashes are unchanged.

Usage:
  MH_ASSETS=/path/to/makehuman/data python3 tools/build-pedestrians.py \
      --out /absolute/path/to/staged-actors [--only ped-summer-05]
"""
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
CATALOGUE = ROOT / "tools" / "peds" / "catalogue.json"
BLENDER = Path(os.environ.get("BLENDER", "/workspace/blender/blender"))
HUMAN = ROOT / "tools" / "peds" / "human.py"
EXPORTER = ROOT / "tools" / "actor_export.py"
NORMALIZER = ROOT / "tools" / "normalize-skinned-glb.py"
INSTALLED_MANIFEST = ROOT / "game" / "js" / "imported-assets.js"
MAX_TRIANGLES = 3000
TARGET_TRIANGLES = 2400
GLTFPACK_VERSION = "1.3.0"
GLTFPACK = ["npm", "exec", "--yes", "--package", f"gltfpack@{GLTFPACK_VERSION}", "--", "gltfpack"]


def digest(*paths: Path) -> str:
    h = hashlib.sha256()
    for path in paths:
        h.update(path.read_bytes())
    return h.hexdigest()


def triangle_count(path: Path) -> int:
    doc = read_glb(path)
    total = 0
    for mesh in doc.get("meshes", []):
        for primitive in mesh.get("primitives", []):
            if "indices" in primitive:
                count = doc["accessors"][primitive["indices"]]["count"]
            else:
                count = doc["accessors"][primitive["attributes"]["POSITION"]]["count"]
            if count % 3:
                raise ValueError("non-triangle source geometry")
            total += count // 3
    return total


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
    prim = doc["meshes"][0]["primitives"][0]
    attrs = prim["attributes"]
    for key in ("POSITION", "NORMAL", "COLOR_0", "JOINTS_0", "WEIGHTS_0"):
        if key not in attrs:
            raise ValueError("missing " + key)
    skin = doc.get("skins", [None])[0]
    if not skin or not (1 <= len(skin.get("joints", [])) <= 32):
        raise ValueError("missing or oversized skin")
    if len(doc.get("animations", [])) < 2:
        raise ValueError("expected idle and walk clips")
    tris = doc["accessors"][prim["indices"]]["count"] // 3 if "indices" in prim else doc["accessors"][attrs["POSITION"]]["count"] // 3
    if not (1 <= tris <= MAX_TRIANGLES):
        raise ValueError("triangle count outside budget: %d" % tris)
    return {"triangles": tris, "joints": len(skin["joints"]), "bytes": path.stat().st_size}


def triangle_target(entry: dict) -> int:
    target = entry.get("triangle_target", TARGET_TRIANGLES)
    if isinstance(target, bool) or not isinstance(target, int) or not (1 <= target <= MAX_TRIANGLES):
        raise ValueError("triangle_target must be an integer from 1 to %d" % MAX_TRIANGLES)
    return target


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
    exporter_hash = digest(HUMAN, EXPORTER, NORMALIZER, catalogue_path, INSTALLED_MANIFEST, Path(__file__))
    exporter_hash = hashlib.sha256((exporter_hash + "\nmeshoptimizer-gltfpack-" + GLTFPACK_VERSION).encode()).hexdigest()
    meta_path = out / "build-meta.json"
    meta = json.loads(meta_path.read_text()) if meta_path.exists() else {}
    report = {"catalogue": str(catalogue_path), "exporterHash": exporter_hash, "results": {}}
    wanted = set(args.only)
    failures = 0
    for entry in catalogue["pedestrians"]:
        actor_id = entry["id"]
        if wanted and actor_id not in wanted:
            continue
        try:
            target_triangles = triangle_target(entry)
        except ValueError as exc:
            failures += 1
            report["results"][actor_id] = {"status": "failed", "error": str(exc)}
            print("FAILED", actor_id, exc, flush=True)
            continue
        target = out / (actor_id + ".glb")
        key = actor_id
        previous = meta.get(key, {})
        if target.exists() and previous.get("hash") == exporter_hash:
            try:
                report["results"][actor_id] = {"status": "skipped", **validate(target)}
                continue
            except Exception:
                pass
        raw = out / (actor_id + ".raw.glb")
        optimized = out / (actor_id + ".optimized.glb")
        tmp = out / (actor_id + ".tmp.glb")
        env = os.environ.copy()
        env.update({
            "PED_CONFIG": str(catalogue_path),
            "PED_ID": actor_id,
            "SN_ACTOR_GLB": str(raw),
            "SN_ACTOR_SKIN": "1",
            "SN_ACTOR_RAW": "1",
            "MH_ASSETS": env.get("MH_ASSETS", "/workspace/mhassets/root"),
        })
        command = [args.blender, "-b", "--python", str(HUMAN), "--", str(out / (actor_id + "-preview")), "0", "8"]
        print("BUILD", actor_id, flush=True)
        proc = subprocess.run(command, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        log_path = out / (actor_id + ".log")
        log_path.write_text(proc.stdout)
        if proc.returncode != 0 or not raw.exists():
            failures += 1
            report["results"][actor_id] = {"status": "failed", "exit": proc.returncode, "log": str(log_path)}
            print("FAILED", actor_id, proc.returncode, flush=True)
            continue
        try:
            source_triangles = triangle_count(raw)
            if source_triangles < 1:
                raise ValueError("empty high-poly source")
            ratio = min(1.0, target_triangles / source_triangles)
            simplify = subprocess.run(
                GLTFPACK + ["-i", str(raw), "-o", str(optimized), "-si", f"{ratio:.8f}",
                            "-se", "0.05", "-sp", "-sv", "-kn", "-ke", "-noq", "-af", "0"],
                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
            log_path.write_text(proc.stdout + "\nGLTFPACK\n" + simplify.stdout)
            if simplify.returncode != 0 or not optimized.exists():
                raise RuntimeError("gltfpack failed with exit %d" % simplify.returncode)
            convert = subprocess.run(
                [sys.executable, str(NORMALIZER), str(optimized), str(tmp)],
                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
            with log_path.open("a", encoding="utf-8") as log:
                log.write("\nNORMALIZE\n" + convert.stdout)
            if convert.returncode != 0 or not tmp.exists():
                raise RuntimeError("skinned GLB normalization failed with exit %d" % convert.returncode)
        except Exception as exc:
            failures += 1
            report["results"][actor_id] = {"status": "failed", "error": str(exc), "log": str(log_path)}
            print("FAILED", actor_id, exc, flush=True)
            continue
        try:
            info = validate(tmp)
            tmp.replace(target)
            raw.unlink(missing_ok=True)
            optimized.unlink(missing_ok=True)
            meta[key] = {"hash": exporter_hash, **info}
            report["results"][actor_id] = {"status": "built", **info}
            print("OK", actor_id, info, flush=True)
        except Exception as exc:
            failures += 1
            report["results"][actor_id] = {"status": "invalid", "error": str(exc), "log": str(log_path)}
            print("INVALID", actor_id, exc, flush=True)
    meta_path.write_text(json.dumps(meta, indent=2) + "\n")
    # Emit an installable manifest only after every catalogue entry has a
    # current successful build. Partial --only runs must not look complete.
    if all((out / (entry["id"] + ".glb")).is_file()
           and meta.get(entry["id"], {}).get("hash") == exporter_hash
           for entry in catalogue["pedestrians"]):
        installed_text = INSTALLED_MANIFEST.read_text(encoding="utf-8")
        marker = "const SofiaActorManifest = Object.freeze("
        start = installed_text.find(marker)
        end = installed_text.rfind(");")
        if start < 0 or end < start:
            raise ValueError("could not read reviewed vehicle manifest")
        installed = json.loads(installed_text[start + len(marker):end])
        manifest = {"pedestrians": [], "vehicles": []}
        for entry in catalogue["pedestrians"]:
            outerwear = entry.get("outerwear")
            source = "MakeHuman MPFB2 2.0.18 + MakeHuman system assets CC0; Blender and meshoptimizer gltfpack 1.3.0"
            license_ids = ["CC0-1.0"]
            clothes_source = entry.get("clothes_source")
            if clothes_source:
                clothes_author = entry["clothes_author"]
                clothes_license = entry["clothes_license"]
                source += f"; outfit {entry['clothes']} by {clothes_author}, {clothes_source} ({clothes_license})"
                if clothes_license not in license_ids:
                    license_ids.append(clothes_license)
            if outerwear:
                author = entry["outerwear_author"]
                outerwear_source = entry["outerwear_source"]
                outerwear_license = entry["outerwear_license"]
                source += f"; {outerwear} by {author}, {outerwear_source} ({outerwear_license})"
                if outerwear_license not in license_ids:
                    license_ids.append(outerwear_license)
            manifest["pedestrians"].append({
                "id": entry["id"],
                "path": entry["id"] + ".glb",
                "season": entry.get("season", "winter" if entry.get("winter") else "summer"),
                "source": source,
                "license": "; ".join(license_ids),
            })
        for vehicle in installed.get("vehicles", []):
            source = ROOT / "game" / "assets" / "actors" / vehicle["file"]
            target = out / vehicle["file"]
            if not source.is_file():
                raise FileNotFoundError("reviewed vehicle asset is missing: " + str(source))
            if not target.is_file() or target.read_bytes() != source.read_bytes():
                import shutil
                shutil.copy2(source, target)
            manifest["vehicles"].append({
                "id": vehicle["id"],
                "path": vehicle["file"],
                "kind": vehicle["kind"],
                "profile": vehicle["profile"],
                "source": vehicle["source"],
                "license": vehicle["license"],
            })
        (out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    (out / "build-report.json").write_text(json.dumps(report, indent=2) + "\n")
    print("REPORT", out / "build-report.json", "failures", failures)
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
