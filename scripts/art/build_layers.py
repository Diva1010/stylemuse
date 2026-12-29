#!/usr/bin/env python3
"""Dev tool, not part of the app: split cut-out pictures into the head layer (drawn behind) and the body layer (drawn in front).

    python3 scripts/art/build_layers.py <folder of cut-outs from cutout.py> [scripts/art/woman.json]

Bodies: everything above the neck line is erased, and so is hair hanging below it (hair belongs to the head layer, so that it
moves with the head and sits behind the shoulders). Heads: what is above the neck line, plus that hair, continued a little way under
the clothes so that tilting the head does not open a gap.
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
HAIR_FLOOR = 900  # no hair below this source row
UNDER = 26  # source pixels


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


def paste_eyes(rgba, other, spec, mirror):
    """Swap in the eyes of another frame, inside soft-edged ovals. `mirror` flips that frame first, so left becomes right."""
    if mirror:
        other = other[:, ::-1]  # the face is centred in the picture, so each eye lands on the other one's place
    (rx, ry), feather = spec["radius"], spec["feather"]
    y, x = np.ogrid[: rgba.shape[0], : rgba.shape[1]]
    out = rgba.astype(float)
    for cx, cy in spec["centres"]:
        d = np.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2)
        w = np.clip((1 - d) * min(rx, ry) / feather, 0, 1)[..., None]
        out[..., :3] = out[..., :3] * (1 - w) + other[..., :3] * w
    return out.round().astype(np.uint8)


def find_hair(rgba, above, clothes):
    """Warm, dark pixels that are joined to the hair on the head. Blue coats, grey linings and pale clothes don't pass."""
    r, g, b = (rgba[..., i].astype(np.int16) for i in range(3))
    lum = (r * 30 + g * 59 + b * 11) // 100
    dark = (rgba[..., 3] > 20) & (((r - b >= 3) & (lum < 125) & (r - g < 40)) | (lum < 32))
    dark[HAIR_FLOOR:] = False
    dark &= ~clothes
    dark = ndimage.binary_opening(dark, iterations=1)
    labels, _ = ndimage.label(dark)
    seeds = np.unique(labels[above & dark])
    hair = np.isin(labels, seeds[seeds != 0])
    # close the small holes that highlights leave, and take the soft fringe around the strands
    hair = ndimage.binary_closing(hair, iterations=3)
    hair = ndimage.binary_dilation(hair, iterations=2)
    # the dilation must not drag pale cloth along with it
    warm = ((r - b >= 3) & (lum < 140)) | (lum < 40)  # grey shading on a white shirt is neutral, hair is not
    # the shaded rim of pale cloth is warm and dim too: leave anything mid-toned that hugs it with the body
    pale = ndimage.binary_opening(~above & (lum > 165) & (rgba[..., 3] > 240), iterations=3)
    rim = ndimage.binary_dilation(pale, iterations=9) & (lum > 55)
    return hair & warm & ~rim & ~clothes & (rgba[..., 3] > 0)


def extend_under(head, keep, covered):
    """Grow the head layer a little way underneath the clothes, so a tilted head uncovers more of itself and not a gap."""
    lum = head[..., :3].mean(axis=2)
    dist, (iy, ix) = ndimage.distance_transform_edt(~(keep & (head[..., 3] > 240) & (lum < 110)), return_indices=True)
    grow = covered & ~keep & (dist <= UNDER)
    head[grow] = head[iy[grow], ix[grow]]
    keep |= grow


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
            line = cfg["lines"][spec["line"]]
            above = above_line(rgba.shape, line)
            clothes = polygons(rgba.shape, cfg["clothes"][spec["line"]])
            hair = find_hair(rgba, above, clothes)
            layer = rgba.copy()
            if kind == "bodies":
                keep = ~above & ~hair
                layer[~keep] = 0
                # drop crumbs left where hair was erased
                labels, count = ndimage.label(layer[..., 3] > 20)
                if count > 1:
                    sizes = ndimage.sum(np.ones_like(labels), labels, range(1, count + 1))
                    layer[np.isin(labels, 1 + np.flatnonzero(sizes < 4000))] = 0
                if spec["line"] == "casual":
                    # fade the top of the bare neck, so it melts into the head's own neck
                    xs, ys = zip(*line)
                    depth = np.arange(rgba.shape[0])[:, None] - np.interp(np.arange(rgba.shape[1]), xs, ys)[None, :]
                    ramp = np.where(polygons(rgba.shape, [cfg["neck"]]), np.clip(depth / 10, 0, 1), 1)
                    layer[..., 3] = (layer[..., 3] * ramp).astype(np.uint8)
                size, offset, limit, sub = BODY, body_offset, LIMIT["body"], "body"
            else:
                keep = above | hair
                if "eyes" in spec:
                    other = np.array(Image.open(Path(cut_dir) / f"{spec['eyes']}.png").convert("RGBA"))
                    layer = paste_eyes(layer, other, cfg["eyes"], spec.get("mirror", False))
                if spec.get("neck"):
                    keep |= polygons(rgba.shape, [cfg["neck"]])
                covered = ~above & ~hair & (rgba[..., 3] == 255)
                extend_under(layer, keep, covered)
                layer[~keep] = 0
                size, offset, limit, sub = HEAD, head_offset, LIMIT["head"], "head"
            bytes_, q = save_webp(on_canvas(layer, size, scale, offset), out / sub / f"{name}.webp", limit)
            report[f"{sub}/{name}"] = (bytes_, q, int((hair & ~above).sum()))
    neck = [round((pivot[0] - frame["left"]) * scale), round((pivot[1] - frame["top"]) * scale)]
    rig = {"body": BODY, "head": HEAD, "headNeck": HEAD_NECK, "looks": {n.split("/")[0]: {"neck": neck} for n in cfg["bodies"]}}
    (out / "rig.json").write_text(json.dumps(rig) + "\n")
    for k, (b, q, h) in report.items():
        print(f"{k:22s} {b / 1000:5.1f} KB  quality {q}  hair below neck line: {h} px")
    print("neck point on body:", neck)


if __name__ == "__main__":
    main(*sys.argv[1:3])
