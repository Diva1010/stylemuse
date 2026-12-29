#!/usr/bin/env python3
"""Dev tool: put the head on the bodies, straight and tilted, draw a sheet and measure the neck joint and frame jumps.

    python3 scripts/art/rig_check.py <cut-out folder> <output folder> [scripts/art/man.json]
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path("public/art/character/woman")
TILTS = (-3, 0, 3)  # the app never tilts further


def load(p):
    return Image.open(ROOT / p).convert("RGBA")


def compose(head, body, rig, look, tilt):
    nx, ny = rig["looks"][look]["neck"]
    hx, hy = rig["headNeck"]
    h = load(head).rotate(-tilt, resample=Image.BICUBIC, center=(hx, hy))
    canvas = Image.new("RGBA", tuple(rig["body"]), (0, 0, 0, 0))
    layer = canvas.copy()
    layer.paste(h, (nx - hx, ny - hy))
    canvas.alpha_composite(layer)
    canvas.alpha_composite(load(body))
    return canvas


def holes(im, neck):
    """See-through pixels enclosed by the figure near the neck."""
    nx, ny = neck
    solid = np.array(im)[..., 3] > 128
    gap = ndimage.binary_fill_holes(solid) & ~solid
    return int(gap[ny - 40 : ny + 40, nx - 50 : nx + 50].sum())


def under_jaw_gap(im, neck):
    """See-through pixels in the column of the neck, from just above the joint to just below."""
    nx, ny = neck
    a = np.array(im)[ny - 12 : ny + 24, nx - 22 : nx + 22, 3]
    return int((a < 200).sum())


def on_body_canvas(cut_dir, source, config):
    """The single source picture, scaled and placed like the layers."""
    f = config["frame"]
    s = 600 / f["width"]
    src = Image.open(Path(cut_dir) / f"{source}.png").convert("RGBa")
    ref = Image.new("RGBA", (600, 1020))
    ref.paste(src.resize((round(src.width * s), round(src.height * s)), Image.LANCZOS).convert("RGBA"), (round(-f["left"] * s), round(-f["top"] * s)))
    return ref


def main(cut_dir, out_dir, config="scripts/art/woman.json"):
    global ROOT
    cfg = json.loads(Path(config).read_text())
    ROOT = Path(cfg["out"])
    rig = json.loads((ROOT / "rig.json").read_text())
    out = Path(out_dir)
    bodies = [n for n, b in cfg["bodies"].items() if not b.get("whole")]

    print("== neck joint: see-through pixels (enclosed / under jaw), idle head at -3, 0, +3 degrees ==")
    for hat in ("bare", "beanie"):
        sheet = Image.new("RGB", (360 * 3, 300 * len(bodies)), (255, 0, 200))
        for row, body in enumerate(bodies):
            look = body.split("/")[0]
            neck = rig["looks"][look]["neck"]
            results = []
            for col, tilt in enumerate(TILTS):
                im = compose(f"head/{hat}/idle.webp", f"body/{body}.webp", rig, look, tilt)
                results.append((holes(im, neck), under_jaw_gap(im, neck)))
                crop = im.crop((neck[0] - 90, neck[1] - 80, neck[0] + 90, neck[1] + 70)).resize((360, 300), Image.LANCZOS)
                sheet.paste(crop, (col * 360, row * 300), crop)
                ImageDraw.Draw(sheet).text((col * 360 + 4, row * 300 + 4), f"{body} {hat} {tilt:+d}", fill=(0, 0, 0))
            ok = "PASS" if not any(a or b for a, b in results) else "FAIL"
            print(f"{ok}  {body:14s} {hat:6s} " + "  ".join(f"{a}/{b}" for a, b in results))
        sheet.save(out / f"neck-{hat}.png")

    print("== raised hand: opaque pixels of the source lost by the neck erase ==")
    s = 600 / cfg["frame"]["width"]
    left = cfg["frame"]["left"]
    for body in bodies:
        if not body.endswith("/wave"):
            continue
        look = body.split("/")[0]
        ref = np.array(on_body_canvas(cut_dir, cfg["bodies"][body]["source"], cfg))[..., 3]
        got = np.array(load(f"body/{body}.webp"))[..., 3]
        area = slice(round((1208 - left) * s), 600) if cfg["bodies"][body].get("handSide", "right" if look in ("work", "luxury") else "left") == "right" else slice(0, round((505 - left) * s))
        rows = slice(0, round(900 * s))
        lost = int(((ref[rows, area] > 200) & (got[rows, area] < 100)).sum())
        print(f"{'PASS' if lost <= 5 else 'FAIL'}  {body:14s} {lost} px lost")

    print("== two layers against the single picture, neck area, straight ==")
    for body in bodies:
        look = body.split("/")[0]
        hat = "beanie" if look == "winter" else "bare"
        nx, ny = rig["looks"][look]["neck"]
        im = np.array(compose(f"head/{hat}/idle.webp", f"body/{body}.webp", rig, look, 0)).astype(float)
        ref = np.array(on_body_canvas(cut_dir, cfg["bodies"][body]["source"], cfg)).astype(float)
        d = np.abs(im - ref)[ny - 30 : ny + 40, nx - 40 : nx + 40, :3].mean(axis=2)
        print(f"{body:14s} {hat:6s} average difference {d.mean():4.1f}/255, clearly different {100 * (d > 30).mean():4.1f}%")

    print("== head frames against the idle head, as seen on a body (jumps) ==")
    for hat, look in (("bare", "casual"), ("beanie", "winter")):
        def seen(n):
            return np.array(compose(f"head/{n}.webp", f"body/{look}/idle.webp", rig, look, 0)).astype(float)[:420]

        base = seen(f"{hat}/idle")
        face = np.zeros(base.shape[:2], bool)
        face[90:250, 210:390] = True
        for name in cfg["heads"]:
            if not name.startswith(hat + "/") or name.endswith("/idle"):
                continue
            o = seen(name)
            a, b = base[..., 3] > 128, o[..., 3] > 128
            diff = 100 * (a ^ b).sum() / a.sum()
            colour = np.abs(base - o)[..., :3][a & b & ~face].mean()
            print(f"{'PASS' if diff < 2 else 'FAIL'}  {name:18s} outline {diff:.2f}%  colour outside the face {colour:.1f}/255")

    def sheet(cells, cols, path, crop):
        w, h = crop[2] - crop[0], crop[3] - crop[1]
        im = Image.new("RGB", (w * cols, h * ((len(cells) + cols - 1) // cols)), (190, 186, 220))
        for i, (label, c) in enumerate(cells):
            c = c.crop(crop)
            im.paste(c, ((i % cols) * w, (i // cols) * h), c)
            ImageDraw.Draw(im).text(((i % cols) * w + 4, (i // cols) * h + 4), label, fill=(0, 0, 0))
        im.save(path)

    frames = []
    for hat, look in (("bare", "casual"), ("beanie", "winter")):
        frames += [(n, compose(f"head/{n}.webp", f"body/{look}/idle.webp", rig, look, 0)) for n in cfg["heads"] if n.startswith(hat)]
    sheet(frames, 7, out / "frames.png", (140, 20, 460, 420))
    whole = [(n, compose(f"head/{'beanie' if n.startswith('winter') else 'bare'}/idle.webp", f"body/{n}.webp", rig, n.split("/")[0], 0)) for n in bodies]
    whole.append(("winter/sip", load("body/winter/sip.webp")))
    sheet(whole, 7, out / "bodies.png", (0, 0, 600, 1020))


if __name__ == "__main__":
    main(*sys.argv[1:4])
