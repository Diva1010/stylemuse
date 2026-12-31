#!/usr/bin/env python3
"""Dev tool, not part of the app: cut out the Home avatar pictures and save them as WebP.

    pip install -r scripts/art/requirements.txt
    python3 scripts/art/avatar.py          # art-src/avatar/*.png -> public/art/avatar/*.webp

Afterwards redraw the skin boxes in skin.py if the pictures moved, and run it.

Names are <body>-<pose>.png, for example women-default.png and women-wave.png. All the pictures of one body are
trimmed with the same box, so the person does not jump when one is swapped for another.
"""
import sys
from pathlib import Path

from PIL import Image
from rembg import new_session, remove

HEIGHT = 900


def main(src="art-src/avatar", out="public/art/avatar"):
    session = new_session("isnet-general-use")
    Path(out).mkdir(parents=True, exist_ok=True)
    groups = {}
    for f in sorted(Path(src).glob("*-*.png")):
        cut = remove(Image.open(f).convert("RGB"), session=session, post_process_mask=False).convert("RGBA")
        groups.setdefault(f.stem.split("-")[0], []).append((f.stem, cut))
    for body, pictures in groups.items():
        boxes = [c.getchannel("A").point(lambda a: 255 if a > 60 else 0).getbbox() for _, c in pictures]
        box = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
        for name, cut in pictures:
            part = cut.crop(box)
            size = (round(part.width * HEIGHT / part.height), HEIGHT)
            path = Path(out) / f"{name}.webp"
            part.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA").save(path, "WEBP", quality=86, method=6, alpha_quality=92)
            print(f"{name:16s} {size[0]}x{size[1]}  {path.stat().st_size / 1000:5.1f} KB")


if __name__ == "__main__":
    main(*sys.argv[1:3])
