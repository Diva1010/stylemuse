#!/usr/bin/env python3
"""Dev tool, not part of the app: mark where the skin is in the avatar's pictures, so the app can change its tone.

    python3 scripts/art/skin.py                  # -> public/art/avatar/skin/*.webp
    python3 scripts/art/skin.py --check out      # also writes each picture with its skin painted blue into out/

Skin is found by colour, but only inside the boxes below (in each picture's own pixels): camel coats, tan trousers and
brown bags are too close to skin to tell apart by colour alone. Redraw a box when its picture is replaced.
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ART = Path("public/art")
OUT = ART / "avatar/skin"

# the pictures in everyday clothes (public/art/avatar)
OWN = {
    "women-default": [(115, 45, 300, 232), (160, 188, 262, 300), (68, 488, 122, 585), (255, 438, 305, 482)],
    "women-wave": [(115, 45, 300, 232), (160, 188, 262, 300), (0, 190, 90, 318), (255, 438, 305, 482)],
    "man-default": [(120, 45, 310, 250), (62, 430, 125, 592), (300, 430, 362, 505)],
    "man-wave": [(120, 45, 310, 250), (0, 185, 95, 320), (300, 430, 362, 505)],
}
# the head is skin and hair only, so one box holds all of it
HEAD = {"woman": [(110, 80, 370, 440)], "man": [(125, 185, 355, 440)]}
# the outfit bodies have their own neck and neckline, and some a hand half in a pocket
NECK = {"woman": (250, 222, 350, 325), "man": (250, 222, 350, 300)}
POCKET = {
    "woman": {"work": [(405, 500, 458, 552)], "suit": [(392, 548, 442, 602)]},
    "man": {"casual": [(335, 532, 402, 592)], "work": [(405, 505, 458, 562)], "suit": [(385, 548, 432, 602)]},
}
# hands, arms, necklines and ankles of the outfit bodies (600 x 1020)
BODY = {
    "woman": {
        "casual": {"idle": [(150, 350, 215, 665), (355, 350, 442, 565)], "wave": [(70, 250, 225, 480), (355, 350, 442, 565)]},
        "work": {"idle": [(112, 582, 180, 650), (195, 900, 405, 950)], "wave": [(112, 582, 180, 650), (445, 236, 556, 385), (195, 900, 405, 950)]},
        "luxury": {"idle": [(205, 452, 305, 510), (385, 520, 425, 560)], "wave": [(205, 452, 305, 510), (436, 242, 530, 366)]},
        "suit": {"idle": [(132, 580, 195, 668)], "wave": [(60, 244, 160, 385)]},
        "dress": {"idle": [(145, 325, 222, 675), (345, 325, 445, 615)], "wave": [(75, 250, 222, 480), (345, 325, 445, 615)]},
    },
    "man": {
        "casual": {"idle": [(145, 355, 212, 665), (375, 350, 448, 575)], "wave": [(68, 232, 225, 468), (375, 350, 448, 575)]},
        "work": {"idle": [(118, 582, 190, 655)], "wave": [(118, 582, 190, 655), (446, 232, 560, 378)]},
        "luxury": {"idle": [(110, 572, 170, 655), (385, 532, 428, 575)], "wave": [(60, 232, 160, 365), (385, 532, 428, 575)]},
        "suit": {"idle": [(134, 574, 195, 678)], "wave": [(60, 216, 154, 355)]},
    },
}


def find_skin(img: Image.Image, boxes, sat=0.2, val=0.45):
    rgb = np.asarray(img.convert("RGB")).astype(float) / 255
    alpha = np.asarray(img.getchannel("A")) if img.mode == "RGBA" else np.full(rgb.shape[:2], 255)
    hi, lo = rgb.max(-1), rgb.min(-1)
    span = np.maximum(hi - lo, 1e-6)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    hue = np.where(hi == r, ((g - b) / span) % 6, np.where(hi == g, (b - r) / span + 2, (r - g) / span + 4)) * 60
    skin = (hue >= 6) & (hue <= 29) & (span / np.maximum(hi, 1e-6) >= sat) & (hi >= val) & (alpha > 40)
    inside = np.zeros(skin.shape, bool)
    for x0, y0, x1, y1 in boxes:
        inside[y0:y1, x0:x1] = True
    skin &= inside
    # drop specks (highlights in hair and on buttons), close pinholes, soften the edge
    labels, n = ndimage.label(ndimage.binary_opening(skin, iterations=1))
    if n:
        sizes = ndimage.sum(np.ones_like(labels), labels, range(1, n + 1))
        skin = np.isin(labels, 1 + np.flatnonzero(sizes >= 90))
    skin = ndimage.binary_closing(skin, iterations=2)
    # a glint on a forehead or nose is skin too; bigger gaps (eyes, teeth) stay as they are
    holes, n = ndimage.label(ndimage.binary_fill_holes(skin) & ~skin)
    if n:
        sizes = ndimage.sum(np.ones_like(holes), holes, range(1, n + 1))
        skin |= np.isin(holes, 1 + np.flatnonzero(sizes < 160))
    skin &= alpha > 40
    return np.clip(ndimage.gaussian_filter(skin.astype(float), 0.8), 0, 1), rgb


def save(name, path, boxes, check, sat=0.17, val=0.45):
    img = Image.open(path).convert("RGBA")
    mask, rgb = find_skin(img, boxes, sat, val)
    white = np.full(mask.shape, 255, np.uint8)
    Image.fromarray(np.dstack([white, white, white, (mask * 255).astype(np.uint8)])).save(OUT / f"{name}.webp", "WEBP", quality=80, method=6, alpha_quality=90)
    if check:
        painted = rgb * (1 - mask[..., None] * 0.8) + np.array([0.1, 0.3, 1.0]) * mask[..., None] * 0.8
        out = Image.fromarray(np.dstack([(painted * 255).astype(np.uint8), np.asarray(img.getchannel("A"))]))
        flat = Image.new("RGBA", out.size, (70, 150, 90, 255))
        flat.alpha_composite(out)
        flat.save(Path(check) / f"{name}.png")
    return np.median(rgb[mask > 0.9] * 255, axis=0).round().astype(int).tolist() if (mask > 0.9).any() else None


def main(check=None):
    OUT.mkdir(parents=True, exist_ok=True)
    if check:
        Path(check).mkdir(parents=True, exist_ok=True)
    for name, boxes in OWN.items():
        print(name, save(name, ART / f"avatar/{name}.webp", boxes, check, val=0.4))
    for who, boxes in HEAD.items():
        print(who, "head", save(f"{who}-head", ART / f"character/{who}/head/bare/idle.webp", boxes, check, val=0.4))
    for who, looks in BODY.items():
        for look, poses in looks.items():
            for pose, boxes in poses.items():
                save(f"{who}-{look}-{pose}", ART / f"character/{who}/body/{look}/{pose}.webp", boxes + [NECK[who]] + POCKET[who].get(look, []), check, sat=0.27)


if __name__ == "__main__":
    main(sys.argv[2] if sys.argv[1:2] == ["--check"] else None)
