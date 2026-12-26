#!/usr/bin/env python3
"""Validate per-actor Blender decimation targets against the runtime cap."""
import importlib.util
from pathlib import Path

path = Path(__file__).with_name("build-pedestrians.py")
spec = importlib.util.spec_from_file_location("build_pedestrians", path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

assert module.triangle_target({}) == 2400
assert module.triangle_target({"triangle_target": 2950}) == 2950
for value in (True, 0, -1, 3001, 2400.0, "2950"):
    try:
        module.triangle_target({"triangle_target": value})
        raise AssertionError("invalid triangle target accepted: %r" % (value,))
    except ValueError as exc:
        assert "triangle_target" in str(exc)
print("Pedestrian triangle target contracts passed")
