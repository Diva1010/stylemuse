// Browser-side image helpers. Everything is resized here so we never hold or send
// multi-megabyte phone photos.

export async function loadBitmap(file: Blob): Promise<ImageBitmap> {
  return createImageBitmap(file, { imageOrientation: "from-image" });
}

export function canvasFromBitmap(bm: ImageBitmap, maxSide: number): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(bm.width, bm.height));
  const w = Math.max(1, Math.round(bm.width * scale));
  const h = Math.max(1, Math.round(bm.height * scale));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  c.getContext("2d")!.drawImage(bm, 0, 0, w, h);
  return c;
}

export function toBlob(c: HTMLCanvasElement, type: string, quality = 0.85): Promise<Blob> {
  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error("toBlob failed"))), type, quality),
  );
}

/** Crop transparent margins so cutouts fill their tile on the outfit board. */
export function trimTransparent(c: HTMLCanvasElement, alphaMin = 20, padFrac = 0.01): HTMLCanvasElement {
  const ctx = c.getContext("2d")!;
  const { width: w, height: h } = c;
  const d = ctx.getImageData(0, 0, w, h).data;
  let minX = w, minY = h, maxX = -1, maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > alphaMin) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return c; // fully transparent: leave as is
  const pad = Math.round(Math.max(w, h) * padFrac);
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(w - 1, maxX + pad);
  maxY = Math.min(h - 1, maxY + pad);
  const out = document.createElement("canvas");
  out.width = maxX - minX + 1;
  out.height = maxY - minY + 1;
  out.getContext("2d")!.drawImage(c, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

export function scaleCanvas(c: HTMLCanvasElement, maxSide: number): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(c.width, c.height));
  if (scale === 1) return c;
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(c.width * scale));
  out.height = Math.max(1, Math.round(c.height * scale));
  out.getContext("2d")!.drawImage(c, 0, 0, out.width, out.height);
  return out;
}

/** Flatten a cutout onto white and return base64 JPEG (no data: prefix) for the vision model. */
export async function canvasToJpegBase64OnWhite(c: HTMLCanvasElement, maxSide = 512): Promise<string> {
  const s = scaleCanvas(c, maxSide);
  const out = document.createElement("canvas");
  out.width = s.width;
  out.height = s.height;
  const ctx = out.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(s, 0, 0);
  const blob = await toBlob(out, "image/jpeg", 0.8);
  return blobToBase64(blob);
}

export async function blobToBase64(b: Blob): Promise<string> {
  const buf = new Uint8Array(await b.arrayBuffer());
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < buf.length; i += chunk) {
    bin += String.fromCharCode(...buf.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function base64ToBlob(b64: string, type: string): Blob {
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type });
}

/** Cuts rectangles out of a photo and returns each as a JPEG file named after the source. */
export async function cropFiles(file: Blob, name: string, rects: { x: number; y: number; w: number; h: number }[]): Promise<File[]> {
  const bm = await loadBitmap(file);
  const base = name.replace(/\.[^.]+$/, "");
  const out: File[] = [];
  try {
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      const c = document.createElement("canvas");
      c.width = r.w;
      c.height = r.h;
      c.getContext("2d")!.drawImage(bm, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
      out.push(new File([await toBlob(c, "image/jpeg", 0.92)], `${base}-piece-${i + 1}.jpg`, { type: "image/jpeg" }));
    }
  } finally {
    bm.close?.();
  }
  return out;
}

/** Downscaled copy for detection plus the size of the ORIGINAL so boxes map back to full resolution. */
export async function detectionImage(file: Blob): Promise<{ b64: string; width: number; height: number }> {
  const bm = await loadBitmap(file);
  const { width, height } = bm;
  const small = canvasFromBitmap(bm, 1024);
  bm.close?.();
  return { b64: await canvasToJpegBase64OnWhite(small, 1024), width, height };
}
