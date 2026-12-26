#!/usr/bin/env python3
"""Convert a meshoptimizer GLB to SofiaNights' compact skinned-actor subset.

gltfpack emits indexed geometry and may quantize skin weights and animation
rotations. The runtime consumes a single triangle mesh with
float weights and animation tracks. Close LODs keep indices until load. Normalize
those attributes while preserving the skin, hierarchy and two source clips.
"""
from __future__ import annotations

import json
import struct
import sys
from pathlib import Path


COMPONENTS = {
    5120: ("b", 1), 5121: ("B", 1),
    5122: ("h", 2), 5123: ("H", 2),
    5125: ("I", 4), 5126: ("f", 4),
}
WIDTHS = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


def read_glb(path: Path) -> tuple[dict, bytearray]:
    data = path.read_bytes()
    if len(data) < 20 or data[:4] != b"glTF" or struct.unpack_from("<I", data, 4)[0] != 2:
        raise ValueError("not a GLB 2.0 file")
    if struct.unpack_from("<I", data, 8)[0] != len(data):
        raise ValueError("GLB length mismatch")
    pos, doc, binary = 12, None, None
    while pos < len(data):
        if pos + 8 > len(data):
            raise ValueError("truncated GLB chunk")
        length, kind = struct.unpack_from("<II", data, pos)
        start, end = pos + 8, pos + 8 + length
        if length % 4 or end > len(data):
            raise ValueError("invalid GLB chunk length")
        chunk = data[start:end]
        if kind == 0x4E4F534A:
            if doc is not None or pos != 12:
                raise ValueError("invalid GLB JSON chunk")
            doc = json.loads(chunk.decode("utf-8"))
        elif kind == 0x004E4942:
            if doc is None or binary is not None:
                raise ValueError("invalid GLB BIN chunk")
            binary = bytearray(chunk)
        pos = end
    if doc is None or binary is None:
        raise ValueError("GLB missing JSON or BIN chunk")
    if doc.get("asset", {}).get("version") != "2.0" or len(doc.get("buffers", [])) != 1:
        raise ValueError("unsupported glTF layout")
    if doc["buffers"][0].get("uri"):
        raise ValueError("external buffers are unsupported")
    return doc, binary


def accessor_values(doc: dict, binary: bytearray, index: int) -> tuple[list, dict, int, str]:
    accessor = doc["accessors"][index]
    view = doc["bufferViews"][accessor["bufferView"]]
    code, size = COMPONENTS[accessor["componentType"]]
    width = WIDTHS[accessor["type"]]
    count = accessor["count"]
    view_start = view.get("byteOffset", 0)
    relative = accessor.get("byteOffset", 0)
    offset = view_start + relative
    stride = view.get("byteStride", width * size)
    view_end = view_start + view["byteLength"]
    last_end = offset + max(0, count - 1) * stride + width * size
    if view.get("buffer", 0) != 0 or accessor.get("sparse"):
        raise ValueError("sparse or external accessor is unsupported")
    if stride < width * size or stride % size or offset % size or last_end > view_end or last_end > len(binary):
        raise ValueError("accessor outside GLB buffer")
    values = []
    for i in range(count):
        values.extend(struct.unpack_from("<" + code * width, binary, offset + i * stride))
    return values, accessor, width, code


def normalized(values: list, accessor: dict, code: str) -> list:
    if not accessor.get("normalized"):
        return values
    if code == "b":
        return [max(-1.0, value / 127.0) for value in values]
    if code == "B":
        return [value / 255.0 for value in values]
    if code == "h":
        return [max(-1.0, value / 32767.0) for value in values]
    if code == "H":
        return [value / 65535.0 for value in values]
    raise ValueError("invalid normalized component type")


def append_accessor(doc: dict, binary: bytearray, values: list, code: str,
                    component: int, width: int, count: int, kind: str,
                    is_normalized: bool = False, position_bounds: bool = False) -> int:
    size = COMPONENTS[component][1]
    while len(binary) % size:
        binary.append(0)
    offset = len(binary)
    binary.extend(struct.pack("<" + code * len(values), *values))
    view_index = len(doc["bufferViews"])
    doc["bufferViews"].append({"buffer": 0, "byteOffset": offset, "byteLength": len(values) * size})
    accessor = {"bufferView": view_index, "componentType": component,
                "count": count, "type": kind}
    if is_normalized:
        accessor["normalized"] = True
    if position_bounds:
        accessor["min"] = [min(values[j::width]) for j in range(width)]
        accessor["max"] = [max(values[j::width]) for j in range(width)]
    index = len(doc["accessors"])
    doc["accessors"].append(accessor)
    return index


def convert(src: Path, dst: Path, indexed=False, finish_mesh=None) -> dict:
    doc, binary = read_glb(src)
    meshes = doc.get("meshes", [])
    if len(meshes) != 1 or len(meshes[0].get("primitives", [])) != 1:
        raise ValueError("expected one skinned mesh primitive")
    primitive = meshes[0]["primitives"][0]
    if primitive.get("mode", 4) != 4 or not primitive.get("attributes"):
        raise ValueError("expected triangle mesh attributes")
    if "indices" not in primitive:
        raise ValueError("meshoptimizer output must be indexed")
    raw_indices, index_accessor, _, _ = accessor_values(doc, binary, primitive["indices"])
    indices = [int(value) for value in raw_indices]
    if not indices or len(indices) % 3:
        raise ValueError("invalid triangle index count")
    if index_accessor.get("normalized"):
        raise ValueError("normalized mesh indices are invalid")

    streams = {}
    for semantic, source_index in list(primitive["attributes"].items()):
        values, accessor, width, code = accessor_values(doc, binary, source_index)
        source_count = accessor["count"]
        if max(indices) >= source_count or len(values) != source_count * width:
            raise ValueError("mesh attribute/index count mismatch")
        expanded = []
        for vertex in (range(source_count) if indexed else indices):
            expanded.extend(values[vertex * width:(vertex + 1) * width])

        kind = accessor["type"]
        component = accessor["componentType"]
        is_normalized = bool(accessor.get("normalized"))
        if semantic == "COLOR_0" and width == 4:
            expanded = [value for i, value in enumerate(expanded) if i % 4 != 3]
            width, kind = 3, "VEC3"
        if semantic == "WEIGHTS_0":
            expanded = normalized(expanded, accessor, code)
            if width != 4:
                raise ValueError("skinning weights must have four components")
            for start in range(0, len(expanded), 4):
                row = expanded[start:start + 4]
                total = sum(row)
                if total <= 1e-8:
                    expanded[start:start + 4] = [1.0, 0.0, 0.0, 0.0]
                else:
                    expanded[start:start + 4] = [value / total for value in row]
            code, component, is_normalized = "f", 5126, False
        streams[semantic] = expanded, code, component, width, kind, is_normalized

    if finish_mesh:
        if not indexed:
            raise ValueError("mesh finishing requires indexed geometry")
        finish_mesh({key: stream[0] for key,stream in streams.items()}, indices)
        primitive['indices'] = append_accessor(doc, binary, indices, "H", 5123, 1, len(indices), "SCALAR", False, False)

    for semantic,(expanded,code,component,width,kind,is_normalized) in streams.items():
        accessor_index = append_accessor(
            doc, binary, expanded, code, component, width, len(expanded)//width, kind,
            is_normalized, semantic == "POSITION")
        primitive["attributes"][semantic] = accessor_index
    if not indexed:
        primitive.pop("indices", None)

    # The game's parser accepts float animation tracks. gltfpack stores some
    # rotations as normalized signed 16-bit values; expand those to floats.
    for animation in doc.get("animations", []):
        for sampler in animation.get("samplers", []):
            source_index = sampler["output"]
            values, accessor, width, code = accessor_values(doc, binary, source_index)
            if accessor["componentType"] == 5126 and not accessor.get("normalized"):
                continue
            values = normalized(values, accessor, code)
            accessor_index = append_accessor(
                doc, binary, values, "f", 5126, width, accessor["count"], accessor["type"])
            sampler["output"] = accessor_index

    doc.pop("extensionsUsed", None)
    doc.pop("extensionsRequired", None)
    doc["buffers"][0]["byteLength"] = len(binary)
    json_chunk = json.dumps(doc, separators=(",", ":")).encode("utf-8")
    json_chunk += b" " * (-len(json_chunk) % 4)
    binary.extend(b"\0" * (-len(binary) % 4))
    output = struct.pack("<III", 0x46546C67, 2,
                         12 + 8 + len(json_chunk) + 8 + len(binary))
    output += struct.pack("<II", len(json_chunk), 0x4E4F534A) + json_chunk
    output += struct.pack("<II", len(binary), 0x004E4942) + binary
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_bytes(output)
    return {"triangles": len(indices) // 3, "bytes": len(output)}


def main() -> int:
    if len(sys.argv) != 3:
        raise SystemExit("usage: normalize-skinned-glb.py input.glb output.glb")
    print(json.dumps(convert(Path(sys.argv[1]), Path(sys.argv[2]))))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
