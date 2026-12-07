#!/usr/bin/env python3
"""Generate the SofiaNights launcher icon: a Bulgarian oil rose.

Writes tools/icon.svg, docs/icon.png and the Android mipmaps.
Rendering uses Chromium through Playwright, so no system SVG tools are needed.

Usage: python3 tools/make-icon.py
"""
import asyncio
import math
import pathlib

from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}


def petal(cx, cy, ang, dist, rx, ry, fill, op=1.0, edge=".55", extra=""):
    x = cx + dist * math.cos(ang)
    y = cy + dist * math.sin(ang)
    return (f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="{rx}" ry="{ry}" '
            f'transform="rotate({math.degrees(ang):.1f} {x:.1f} {y:.1f})" '
            f'fill="{fill}" opacity="{op}" stroke="#6d0b2f" stroke-width="2.5" '
            f'stroke-opacity="{edge}" {extra}/>')


def rose(cx, cy, scale, defs_prefix="", full=True):
    """A layered oil rose, centred on (cx, cy). `scale` 1.0 == 330px radius."""
    s = scale
    g = [f'<g transform="translate({cx} {cy}) scale({s}) translate({-cx} {-cy})">']
    if full:
        # leaves behind the bloom
        g.append(petal(cx, cy, math.radians(126), 236, 158, 70, f"url(#{defs_prefix}leaf)", .96, ".35"))
        g.append(petal(cx, cy, math.radians(54), 236, 158, 70, f"url(#{defs_prefix}leaf2)", .96, ".35"))
    # outer ring
    for k in range(8):
        a = math.radians(k * 45 - 90)
        g.append(petal(cx, cy, a, 188, 152, 116, f"url(#{defs_prefix}petalO)"))
    # second ring
    for k in range(6):
        a = math.radians(k * 60 - 90 + 30)
        g.append(petal(cx, cy, a, 124, 112, 88, f"url(#{defs_prefix}petalM)"))
    # third ring
    for k in range(5):
        a = math.radians(k * 72 - 90 + 18)
        g.append(petal(cx, cy, a, 68, 80, 64, f"url(#{defs_prefix}petalI)"))
    # heart
    for k in range(4):
        a = math.radians(k * 90 - 90 + 45)
        g.append(petal(cx, cy, a, 28, 52, 42, f"url(#{defs_prefix}petalC)", 1, ".4"))
    # spiral
    pts = []
    for i in range(52):
        t = i / 51
        a = t * math.pi * 3.6 - math.pi / 2
        r = 46 * (1 - t * .84)
        pts.append(f"{cx + r * math.cos(a):.1f} {cy + r * math.sin(a):.1f}")
    g.append(f'<polyline points="{" ".join(pts)}" fill="none" stroke="#ffe0ea" '
             f'stroke-width="11" stroke-linecap="round" opacity=".9"/>')
    # petal highlights
    for k in range(5):
        a = math.radians(k * 72 - 108)
        x = cx + 150 * math.cos(a) - 24
        y = cy + 150 * math.sin(a) - 30
        g.append(f'<ellipse cx="{x:.1f}" cy="{y:.1f}" rx="34" ry="18" '
                 f'transform="rotate({math.degrees(a) + 90:.1f} {x:.1f} {y:.1f})" '
                 f'fill="#ffe2ec" opacity=".22"/>')
    g.append("</g>")
    return "\n".join(g)


DEFS = """
  <linearGradient id="bg" x1="0" y1="0" x2=".3" y2="1">
    <stop offset="0" stop-color="#2b1030"/>
    <stop offset=".55" stop-color="#4a1230"/>
    <stop offset="1" stop-color="#6d1330"/>
  </linearGradient>
  <radialGradient id="glow" cx=".5" cy=".46" r=".55">
    <stop offset="0" stop-color="#ff86b0" stop-opacity=".45"/>
    <stop offset="1" stop-color="#ff86b0" stop-opacity="0"/>
  </radialGradient>
  <radialGradient id="petalO" cx=".38" cy=".3" r=".8">
    <stop offset="0" stop-color="#ef5d92"/>
    <stop offset=".55" stop-color="#cf2f6b"/>
    <stop offset="1" stop-color="#8e1140"/>
  </radialGradient>
  <radialGradient id="petalM" cx=".4" cy=".32" r=".8">
    <stop offset="0" stop-color="#f878a6"/>
    <stop offset=".55" stop-color="#dd4180"/>
    <stop offset="1" stop-color="#9c1549"/>
  </radialGradient>
  <radialGradient id="petalI" cx=".42" cy=".34" r=".8">
    <stop offset="0" stop-color="#ff9dc0"/>
    <stop offset=".6" stop-color="#ea5f95"/>
    <stop offset="1" stop-color="#b41f57"/>
  </radialGradient>
  <radialGradient id="petalC" cx=".45" cy=".36" r=".8">
    <stop offset="0" stop-color="#ffc3d8"/>
    <stop offset=".6" stop-color="#f47ba7"/>
    <stop offset="1" stop-color="#c62d64"/>
  </radialGradient>
  <linearGradient id="leaf" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#6fae55"/>
    <stop offset="1" stop-color="#2f5c2a"/>
  </linearGradient>
  <linearGradient id="leaf2" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#5d9a48"/>
    <stop offset="1" stop-color="#27501f"/>
  </linearGradient>
  <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#ffe6a6"/>
    <stop offset=".5" stop-color="#f2c46a"/>
    <stop offset="1" stop-color="#b9802a"/>
  </linearGradient>
"""

STARS = [(214, 176, 3.4), (300, 118, 2.6), (742, 150, 3.4), (846, 262, 2.6),
         (652, 96, 2.2), (150, 330, 2.4), (884, 388, 2.2), (402, 92, 2.0)]


def svg_full():
    stars = "".join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="#ffe9d2" opacity="{.35 + r * .08:.2f}"/>'
                    for x, y, r in STARS)
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
<defs>{DEFS}</defs>
<rect width="1024" height="1024" rx="224" fill="url(#bg)"/>
<circle cx="512" cy="512" r="360" fill="url(#glow)" opacity=".75"/>
<ellipse cx="512" cy="760" rx="300" ry="70" fill="#1c0714" opacity=".35"/>
{stars}
<circle cx="512" cy="512" r="392" fill="none" stroke="url(#gold)" stroke-width="7" opacity=".55"/>
<circle cx="512" cy="512" r="368" fill="none" stroke="url(#gold)" stroke-width="2" opacity=".35"/>
{rose(512, 508, .87, "")}
</svg>
"""


def svg_fg():
    """Adaptive-icon foreground: rose only, inside the 66% safe zone."""
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
<defs>{DEFS}</defs>
{rose(512, 512, .74, "")}
</svg>
"""


async def render(svg_text, size, out_path, transparent=False):
    html = ("<html><body style='margin:0;background:" +
            ("transparent" if transparent else "#000") +
            f"'><div style='width:{size}px;height:{size}px'>" +
            svg_text.replace('width="1024" height="1024"', f'width="{size}" height="{size}"', 1) +
            "</div></body></html>")
    await _page.set_viewport_size({"width": size, "height": size})
    await _page.set_content(html)
    await _page.wait_for_timeout(60)
    await _page.screenshot(path=str(out_path), omit_background=transparent)


async def main():
    global _page
    svg_path = ROOT / "tools" / "icon.svg"
    full, fg = svg_full(), svg_fg()
    svg_path.write_text(full)

    async with async_playwright() as p:
        browser = await p.chromium.launch()
        ctx = await browser.new_context(device_scale_factor=1)
        _page = await ctx.new_page()
        await render(full, 512, ROOT / "docs" / "icon.png")
        for name, px in SIZES.items():
            d = ROOT / "android" / "res" / f"mipmap-{name}"
            d.mkdir(parents=True, exist_ok=True)
            await render(full, px, d / "ic_launcher.png")
            await render(fg, px, d / "ic_launcher_fg.png", transparent=True)
            print(f"mipmap-{name}: {px}px")
        await browser.close()
    print("wrote tools/icon.svg, docs/icon.png")


if __name__ == "__main__":
    asyncio.run(main())
