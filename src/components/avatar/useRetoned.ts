import { useEffect, useState } from "react";
import { retone, type Rgb } from "../../lib/skin";

const made = new Map<string, Promise<string>>();

const load = async (src: string) => {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
};

async function recolour(src: string, mask: string, base: Rgb, to: Rgb): Promise<string> {
  const [picture, skin] = await Promise.all([load(src), load(mask)]);
  const c = document.createElement("canvas");
  c.width = picture.naturalWidth;
  c.height = picture.naturalHeight;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(skin, 0, 0, c.width, c.height);
  const marks = g.getImageData(0, 0, c.width, c.height).data;
  g.clearRect(0, 0, c.width, c.height);
  g.drawImage(picture, 0, 0);
  const data = g.getImageData(0, 0, c.width, c.height);
  retone(data.data, marks, base, to);
  g.putImageData(data, 0, 0);
  return URL.createObjectURL(await new Promise<Blob>((done, fail) => c.toBlob((b) => (b ? done(b) : fail(new Error("no picture"))))));
}

/** The picture with its skin in another tone; each is made once. Nothing until it is ready, so the old tone never flashes. */
export function useRetoned(src: string, mask: string, base: Rgb, to: Rgb | null): string | undefined {
  const key = to ? `${src}|${to.join()}` : "";
  const [got, setGot] = useState({ key: "", url: "" });
  useEffect(() => {
    if (!key) return;
    let live = true;
    if (!made.has(key)) made.set(key, recolour(src, mask, base, to!));
    made.get(key)!.then(
      (url) => live && setGot({ key, url }),
      () => live && setGot({ key, url: src }), // without the marks the picture is shown as it is
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return !key ? src : got.key === key ? got.url : undefined;
}
