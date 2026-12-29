#!/usr/bin/env python3
"""Dev tool: put the head on the bodies, straight and tilted, draw a sheet and measure the neck joint and frame jumps.

    python3 scripts/art/rig_check.py <cut-out folder> <output folder>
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


def main(cut_dir, out_dir):
    rig = json.loads((ROOT / "rig.json").read_text())
    out = Path(out_dir)
    cases = [("bare/idle", "winter"), ("bare/idle", "casual"), ("beanie/idle", "winter")]
    wide = Image.new("RGB", (600 * 3, 1020 * len(cases)), (190, 186, 220))
    close = Image.new("RGB", (480 * 3, 400 * len(cases)), (255, 0, 200))
    for row, (head, look) in enumerate(cases):
        neck = rig["looks"][look]["neck"]
        for col, tilt in enumerate(TILTS):
            im = compose(f"head/{head}.webp", f"body/{look}/idle.webp", rig, look, tilt)
            wide.paste(im, (col * 600, row * 1020), im)
            crop = im.crop((neck[0] - 60, neck[1] - 55, neck[0] + 60, neck[1] + 45)).resize((480, 400), Image.LANCZOS)
            close.paste(crop, (col * 480, row * 400), crop)
            print(f"{head:12s} on {look:7s} tilt {tilt:+d}: enclosed see-through px {holes(im, neck):4d} | under-jaw see-through px {under_jaw_gap(im, neck):4d}")
            ImageDraw.Draw(close).text((col * 480 + 6, row * 400 + 6), f"{head} / {look} / {tilt:+d}", fill=(0, 0, 0))
    wide.resize((900, 510 * len(cases)), Image.LANCZOS).save(out / "rig-wide.png")
    close.save(out / "rig-neck.png")

    # does the two-layer picture match the single picture it came from?
    for look, source in (("winter", "winter-idle"), ("casual", "body-casual-idle")):
        im = np.array(compose("head/bare/idle.webp", f"body/{look}/idle.webp", rig, look, 0)).astype(float)
        src = Image.open(Path(cut_dir) / f"{source}.png").convert("RGBa")
        s = 600 / 1259
        ref = Image.new("RGBA", (600, 1020))
        ref.paste(src.resize((round(src.width * s), round(src.height * s)), Image.LANCZOS).convert("RGBA"), (round(-234.5 * s), round(-80 * s)))
        ref = np.array(ref).astype(float)
        nx, ny = rig["looks"][look]["neck"]
        d = np.abs(im[..., :3] - ref[..., :3]).mean(axis=2)[ny - 30 : ny + 40, nx - 40 : nx + 40]
        print(f"{look}: neck area differs from the original picture by {d.mean():.1f}/255 on average, {100 * (d > 30).mean():.1f}% of pixels clearly different")
        diff = Image.fromarray(np.clip(np.abs(im - ref)[..., :3].mean(axis=2) * 4, 0, 255).astype(np.uint8))
        diff.save(out / f"diff-{look}.png")

    # skin colour: the shared head comes from the winter pictures, the neck and arms from each body picture
    def patch(n, box):
        return np.array(Image.open(Path(cut_dir) / f"{n}.png").convert("RGB").crop(box)).reshape(-1, 3).mean(axis=0)

    for label, box in (("chin", (840, 572, 890, 595)), ("left cheek", (740, 480, 780, 510)), ("forehead", (850, 300, 890, 320))):
        a, b = patch("winter-idle", box), patch("body-casual-idle", box)
        print(f"skin {label:10s} winter {a.round().astype(int)} casual {b.round().astype(int)} difference {np.abs(a - b).max():.0f}/255")
    neck_skin = patch("body-casual-idle", (845, 640, 885, 670))
    print("casual neck skin", neck_skin.round().astype(int), "vs head chin", patch("winter-idle", (840, 572, 890, 595)).round().astype(int))

    # frame jumps: compare the head layers away from the eyes and mouth
    def head_arr(n):
        return np.array(load(f"head/{n}.webp")).astype(float)

    base = head_arr("bare/idle")
    for other in ("bare/look-left", "bare/look-right", "bare/blink"):
        o = head_arr(other)
        a, b = base[..., 3] > 128, o[..., 3] > 128
        face = np.zeros(a.shape, bool)
        face[170:390, 150:330] = True
        body_px = a & b & ~face
        print(f"{other}: outline differs on {100 * (a ^ b).sum() / a.sum():.2f}% of the head; colour away from the face differs {np.abs(base - o)[..., :3][body_px].mean():.1f}/255")
    names = [f"{h}/{f}" for h in ("bare", "beanie") for f in ("idle", "look-left", "look-right", "blink")]
    frames = Image.new("RGB", (480 * 4, 1200), (190, 186, 220))
    for i, n in enumerate(names):
        frames.paste(load(f"head/{n}.webp"), ((i % 4) * 480, (i // 4) * 600), load(f"head/{n}.webp"))
    frames.save(out / "heads.png")


if __name__ == "__main__":
    main(*sys.argv[1:3])
