#!/usr/bin/env python3
"""Collect pre-group tram ETA forecasts from the actual game in local QA Chromium.

A supplied one-platform dated GTFS map is required. Only the original public
vehicle-position feed is permitted; no observation or independent accuracy is
claimed. Output is a new private local file outside the repository.
"""
import argparse
import asyncio
import collections
import functools
import hashlib
import http.server
import json
import os
import pathlib
import subprocess
import threading
import time
from urllib.parse import urlsplit

from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
MAX_BYTES = 16 * 1024 * 1024
MAX_ROWS = 100000
FEED = "https://gtfs.sofiatraffic.bg/api/v1/vehicle-positions"


def load_map(path):
    if not path.is_file() or path.stat().st_size > MAX_BYTES:
        raise ValueError("Expected bounded local GTFS map JSON")
    return json.loads(path.read_text(encoding="utf-8"))


def handler_factory(instrumented, instrumented_live=None):
    class Handler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def do_GET(self):
            path = urlsplit(self.path).path
            payload = instrumented if path == "/js/trams.js" else instrumented_live if path == "/js/live.js" else None
            if payload is not None:
                self.send_response(200)
                self.send_header("Content-Type", "application/javascript; charset=utf-8")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
                return
            super().do_GET()

    return functools.partial(Handler, directory=str(ROOT / "game"))


async def capture(mapping, duration, interval, chromium_executable=None):
    source = ROOT / "game" / "js" / "trams.js"
    helper = ROOT / "tools" / "capture-tram-eta.js"
    original = source.read_bytes()
    base_sha = hashlib.sha256(original).hexdigest()
    instrumented = subprocess.run(
        ["node", str(helper), "--instrument", str(source)],
        check=True, stdout=subprocess.PIPE, timeout=30
    ).stdout
    journey = mapping.get("schemaVersion") == 2
    instrumented_live = None
    live_sha = None
    if journey:
        live_source = ROOT / "game" / "js" / "live.js"
        live_sha = hashlib.sha256(live_source.read_bytes()).hexdigest()
        instrumented_live = subprocess.run(
            ["node", str(ROOT / "tools" / "capture-tram-journey.js"), "--instrument-live", str(live_source)],
            check=True, stdout=subprocess.PIPE, timeout=30
        ).stdout
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler_factory(instrumented, instrumented_live))
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    base = f"http://127.0.0.1:{httpd.server_port}"
    records = []
    omissions = collections.Counter()
    errors = 0
    frames = 0
    started_ms = int(time.time() * 1000)
    try:
        async with async_playwright() as pw:
            launch = {"executable_path": chromium_executable} if chromium_executable else {}
            browser = await pw.chromium.launch(**launch,args=[
                "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
                "--mute-audio"
            ])
            try:
                context = await browser.new_context(
                    viewport={"width": 430, "height": 900}, device_scale_factor=1,
                    is_mobile=True, has_touch=True, service_workers="block"
                )
                await context.add_init_script(path=str(helper))
                if journey:
                    await context.add_init_script(path=str(ROOT / "tools" / "capture-tram-journey.js"))
                elif mapping.get("schemaVersion") != 1:
                    raise ValueError("Unsupported QA mapping schema")

                async def restricted(route):
                    url = route.request.url
                    # No weather, analytics, location or other outbound traffic.
                    if url.startswith(base + "/") or url == FEED and route.request.method == "GET":
                        await route.continue_()
                    else:
                        await route.abort()

                await context.route("**/*", restricted)
                page = await context.new_page()

                def page_error(_):
                    nonlocal errors
                    errors += 1

                page.on("pageerror", page_error)
                await page.goto(base + "/", wait_until="domcontentloaded")
                await page.wait_for_function("!!window.__sn && !!SofiaArrivalCapture", timeout=60000)
                await page.wait_for_function("!document.getElementById('loading')", timeout=30000)
                # The actual production live adapter, including occupancy and
                # simulation handoff, remains enabled. No synthetic feed or
                # artificial Date.now is installed in this collection path.
                await page.evaluate("""() => {if(!SofiaLive.timer)SofiaLive.start();}""")
                # Validate the selected marker/map before starting the capture.
                await page.evaluate("""m => {(m.schemaVersion===2?SofiaJourneyCapture:SofiaArrivalCapture).prepare(m,geoToTile);}""", mapping)
                deadline = time.monotonic() + duration
                next_poll = time.monotonic()
                while time.monotonic() < deadline:
                    result = await page.evaluate("""m => m.schemaVersion===2?SofiaJourneyCapture.capture(m,geoToTile,Trams.nextAt,()=>Date.now(),[...SofiaLive.tracks.values()].map(t=>t.row)):SofiaArrivalCapture.capture(m,geoToTile,Trams.nextAt)""", mapping)
                    frames += 1
                    records.extend(result["predictions"])
                    omissions.update(result["omitted"])
                    if len(records) > MAX_ROWS:
                        raise ValueError("Capture exceeded maximum rows")
                    next_poll += interval
                    await asyncio.sleep(max(0, min(next_poll, deadline) - time.monotonic()))
                await page.evaluate("() => SofiaLive.stop()")
                await context.close()
            finally:
                await browser.close()
    finally:
        httpd.shutdown()
        httpd.server_close()
        thread.join(timeout=3)
    # This file deliberately does not declare independent ground truth.
    # Combine with separately authorized manual/operator observations only
    # after checking actual collection provenance.
    return {"schemaVersion": mapping["schemaVersion"], "predictionSource": "sofia-game-live-eta",
            "captureProvenance": "actual game QA browser; no independent observations",
            "startedAtMs": started_ms, "finishedAtMs": int(time.time() * 1000),
            "sourceTramsSha256": base_sha, "sourceLiveSha256": live_sha,
            "staticSourceSha256": mapping["staticSource"]["sha256"],
            "frames": frames, "pageErrors": errors, "omitted": dict(omissions),
            "predictions": records}


def write_private(output, data):
    if output.resolve().is_relative_to(ROOT):
        raise ValueError("Write raw QA observations outside the repository")
    encoded = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    if len(encoded) > MAX_BYTES:
        raise ValueError("Capture exceeds 16 MiB")
    with os.fdopen(os.open(output, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "wb") as file:
        file.write(encoded)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mapping", type=pathlib.Path)
    parser.add_argument("output", type=pathlib.Path)
    parser.add_argument("--duration", type=int, default=300, help="Collection seconds (20–7200)")
    parser.add_argument("--chromium-executable", type=pathlib.Path, help="Optional installed Chromium executable for local QA")
    parser.add_argument("--interval", type=int, default=20, help="Seconds between captures (20–60)")
    args = parser.parse_args()
    if not 20 <= args.duration <= 7200 or not 20 <= args.interval <= 60:
        parser.error("Choose duration 20–7200s and interval 20–60s")
    if args.output.exists() or args.output.resolve().is_relative_to(ROOT):
        parser.error("Choose a new private output outside the checkout")
    result = asyncio.run(capture(load_map(args.mapping), args.duration, args.interval, str(args.chromium_executable) if args.chromium_executable else None))
    write_private(args.output, result)
    estimated = sum(p["status"] == "estimated" for p in result["predictions"])
    print(json.dumps({"frames": result["frames"], "predictionRows": len(result["predictions"]),
                      "estimated": estimated, "omitted": result["omitted"], "pageErrors": result["pageErrors"]}))
    if result["pageErrors"] or not estimated:
        raise SystemExit(2)
