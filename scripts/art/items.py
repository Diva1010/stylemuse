#!/usr/bin/env python3
"""Dev tool, not part of the app: cut out the vibe-card item pictures and save them as 512x512 WebP files under 40 KB.

    pip install -r scripts/art/requirements.txt
    python3 scripts/art/items.py                 # public/art/incoming/item-*.png -> public/art/items/*.webp

Each item is trimmed to its own outline and centred, so it touches two opposite edges of the square.
The box of every item is printed: VibeScenes.tsx needs those numbers to put the picture where the drawing was.
"""
import io
import sys
from pathlib import Path

from PIL import Image, ImageOps
from rembg import new_session, remove

SIZE, LIMIT = 512, 40_000


def main(src="public/art/incoming", out="public/art/items"):
    session = new_session("isnet-general-use")
    Path(out).mkdir(parents=True, exist_ok=True)
    for f in sorted(Path(src).glob("item-*.png")):
        cut = remove(ImageOps.exif_transpose(Image.open(f)).convert("RGB"), session=session).convert("RGBA")
        cut = cut.crop(cut.getchannel("A").point(lambda a: 255 if a > 20 else 0).getbbox())
        scale = SIZE / max(cut.size)
        w, h = round(cut.width * scale), round(cut.height * scale)
        canvas = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
        canvas.paste(cut.convert("RGBa").resize((w, h), Image.LANCZOS).convert("RGBA"), ((SIZE - w) // 2, (SIZE - h) // 2))
        for quality in (90, 84, 76, 68, 60, 50, 40):
            buf = io.BytesIO()
            canvas.save(buf, "WEBP", quality=quality, method=6, alpha_quality=90)
            if buf.tell() < LIMIT:
                break
        (Path(out) / f"{f.stem}.webp").write_bytes(buf.getvalue())
        print(f"{f.stem:16s} {w}x{h}  {buf.tell() / 1000:5.1f} KB  quality {quality}")


if __name__ == "__main__":
    main(*sys.argv[1:3])
