#!/usr/bin/env python3
"""Dev tool, not part of the app: remove the plain background from source pictures with rembg.

    pip install -r scripts/art/requirements.txt
    python3 scripts/art/cutout.py                        # art-src -> art-src/cut
    python3 scripts/art/cutout.py art-src art-src/cut "man-*"   # only some of them
    python3 scripts/art/build_layers.py art-src/cut      # -> public/art

Writes a transparent PNG at the source size for every picture. build_layers.py turns those into the WebP layers.
The model (ISNet general use) is downloaded by rembg on first run.
"""
import sys
from pathlib import Path

from PIL import Image
from rembg import new_session, remove

MODEL = "isnet-general-use"


def main(src: str = "art-src", out: str = "art-src/cut", pattern: str = "*") -> None:
    session = new_session(MODEL)
    Path(out).mkdir(parents=True, exist_ok=True)
    for f in sorted(Path(src).glob(pattern)):
        if f.suffix.lower() not in (".png", ".jpg", ".jpeg", ".webp"):
            continue
        cut = remove(Image.open(f).convert("RGB"), session=session, post_process_mask=False)
        cut.save(Path(out) / f"{f.stem}.png")
        print("cut", f.name, cut.size)


if __name__ == "__main__":
    main(*sys.argv[1:4])
