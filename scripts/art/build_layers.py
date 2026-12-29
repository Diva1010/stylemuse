#!/usr/bin/env python3
"""Dev tool, not part of the app: split cut-out pictures into the head layer (drawn behind) and the body layer (drawn in front).

    python3 scripts/art/build_layers.py <folder of cut-outs from cutout.py> [scripts/art/woman.json]

Bodies: everything above the neck line is erased (except a raised hand, the config's "keep" area). The rest of the picture,
neck and hanging hair included, stays. Heads: what is above the neck line, continued a little way under the body so that
tilting the head does not open a gap.
"""
import io
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

BODY = (600, 1020)
HEAD = (480, 600)
HEAD_NECK = (240, 400)  # where the neck pivot lands on the head canvas
LIMIT = {"body": 80_000, "head": 70_000}
UNDER = 56  # source pixels


def above_line(shape, line):
    """True for pixels above the neck line."""
    xs, ys = zip(*line)
    edge = np.interp(np.arange(shape[1]), xs, ys)
    return np.arange(shape[0])[:, None] < edge[None, :]


def polygons(shape, polys):
    im = Image.new("1", (shape[1], shape[0]), 0)
    d = ImageDraw.Draw(im)
    for poly in polys:
        d.polygon([tuple(p) for p in poly], fill=1)
    return np.array(im, dtype=bool)


def extend_under(head, keep, covered):
    """Grow the head layer a little way underneath the body, so a tilted head uncovers more of itself and not a gap."""
    lum = head[..., :3].mean(axis=2)
    red = head[..., 0].astype(int) - head[..., 1] > 25  # a scarf must not be smeared in as hair
    dist, (iy, ix) = ndimage.distance_transform_edt(~(keep & (head[..., 3] > 240) & (lum < 80) & ~red), return_indices=True)
    grow = covered & ~keep & (dist <= UNDER)
    head[grow] = head[iy[grow], ix[grow]]
    keep |= grow


def solid_face(rgba, original, box):
    """Background removal can leave teeth and eyes partly see-through: inside `box`, put back the original, fully solid."""
    im = Image.new("1", (rgba.shape[1], rgba.shape[0]), 0)
    ImageDraw.Draw(im).ellipse(box, fill=1)
    face = np.array(im, dtype=bool)
    rgba[face, :3] = original[face]
    rgba[face, 3] = 255


def tuck_neck(head, neck, area, line, rim):
    """Put a strip of neck behind the head, from just above the jaw line downwards: the body covers it until a tilted head
    leaves a sliver open. For short hair, where there is nothing hanging to do that job."""
    place = polygons(head.shape, [area]) & (neck[..., 3] > 128)
    under = place & ~above_line(head.shape, [[x, y - 8] for x, y in line])
    over = head.astype(float) / 255
    alpha = over[..., 3:]
    mixed = over[..., :3] * alpha + neck[..., :3] / 255 * (1 - alpha)
    head[under, :3] = np.round(mixed[under] * 255).astype(np.uint8)
    head[under, 3] = 255
    # and thicken the lower edge of the jaw by a hair, so tilting it does not lift it off the edge of the body
    solid = head[..., 3] > 240
    dist, (iy, ix) = ndimage.distance_transform_edt(~solid, return_indices=True)
    grow = ~solid & (dist <= rim)
    grow[: min(y for _, y in line)] = False  # the hair and ears stay as they are
    head[grow, :3] = head[iy[grow], ix[grow], :3]
    head[grow, 3] = 255


def on_canvas(rgba, size, scale, offset):
    """Scale a source-sized layer and place it so that source point (0, 0) lands at `offset`."""
    im = Image.fromarray(rgba)
    # premultiplied resampling, so transparent pixels don't leave a fringe
    small = im.convert("RGBa").resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS).convert("RGBA")
    canvas = Image.new("RGBA", size, (0, 0, 0, 0))
    canvas.paste(small, (round(offset[0]), round(offset[1])))
    return canvas


def save_webp(im, path, limit):
    path.parent.mkdir(parents=True, exist_ok=True)
    for quality in (92, 88, 84, 80, 74, 68, 60):
        buf = io.BytesIO()
        im.save(buf, "WEBP", quality=quality, method=6, alpha_quality=90)
        if buf.tell() <= limit:
            break
    path.write_bytes(buf.getvalue())
    return buf.tell(), quality


def main(cut_dir, config="scripts/art/woman.json"):
    cfg = json.loads(Path(config).read_text())
    out = Path(cfg["out"])
    frame, pivot = cfg["frame"], cfg["neckPivot"]
    scale = BODY[0] / frame["width"]
    body_offset = (-frame["left"] * scale, -frame["top"] * scale)
    head_offset = (HEAD_NECK[0] - pivot[0] * scale, HEAD_NECK[1] - pivot[1] * scale)
    report = {}
    for kind in ("heads", "bodies"):
        for name, spec in cfg[kind].items():
            rgba = np.array(Image.open(Path(cut_dir) / f"{spec['source']}.png").convert("RGBA"))
            if "face" in cfg:
                original = np.array(Image.open(Path(cfg["face"]["from"]) / f"{spec['source']}.png").convert("RGB"))
                solid_face(rgba, original, cfg["face"]["box"])
            layer = rgba.copy()
            above = np.zeros(rgba.shape[:2], bool) if spec.get("whole") else above_line(rgba.shape, cfg["lines"][spec["line"]])
            if kind == "bodies":
                keep = ~above
                if "keep" in spec:
                    keep |= polygons(rgba.shape, [spec["keep"]])
                layer[~keep] = 0
                if "clear" in spec:
                    rgb = layer[..., :3].astype(int)
                    grey = (rgb.max(axis=2) - rgb.min(axis=2) < 18) & (rgb.mean(axis=2) > 80) & (rgb.mean(axis=2) < 185)
                    faint = layer[..., 3] < 200  # the cut-out often leaves a thin haze of background
                    layer[(grey | faint) & polygons(rgba.shape, [spec["clear"]])] = 0
                size, offset, limit, sub = BODY, body_offset, LIMIT["body"], "body"
            else:
                # a few rows past the line too: otherwise scaling leaves a hairline through the hair where the layers meet
                strand = (rgba[..., :3].mean(axis=2) < 80) & (rgba[..., 0].astype(int) - rgba[..., 1] <= 25) & (rgba[..., 3] > 0)
                keep = above | (ndimage.binary_dilation(above, structure=np.ones((3, 1)), iterations=10) & strand)
                neck = cfg.get("neck")
                if neck is None:
                    extend_under(layer, keep, ~above & (rgba[..., 3] == 255))
                layer[~keep] = 0
                if neck:
                    tucked = np.array(Image.open(Path(cut_dir) / f"{neck['source']}.png").convert("RGBA"))
                    tuck_neck(layer, tucked, neck["area"], cfg["lines"][spec["line"]], neck["rim"])
                size, offset, limit, sub = HEAD, head_offset, LIMIT["head"], "head"
            bytes_, q = save_webp(on_canvas(layer, size, scale, offset), out / sub / f"{name}.webp", limit)
            report[f"{sub}/{name}"] = (bytes_, q)
    neck = [round((pivot[0] - frame["left"]) * scale), round((pivot[1] - frame["top"]) * scale)]
    rig = {"body": BODY, "head": HEAD, "headNeck": HEAD_NECK, "looks": {n.split("/")[0]: {"neck": neck} for n in cfg["bodies"]}}
    (out / "rig.json").write_text(json.dumps(rig) + "\n")
    for k, (b, q) in report.items():
        print(f"{k:22s} {b / 1000:5.1f} KB  quality {q}{'  OVER the size limit' if b > LIMIT[k.split('/')[0]] else ''}")
    print("neck point on body:", neck)


if __name__ == "__main__":
    main(*sys.argv[1:3])
