// In-browser background removal via Transformers.js. Free and private: the model runs on-device.
// First use downloads the model (cached by the browser afterwards).
//
// Several loading strategies are tried in order, because models differ in how Transformers.js can load them:
//  - "model": AutoModel + AutoProcessor with an explicit preprocessing config. Needed for briaai/RMBG-1.4, whose config declares a
//    model type the simple pipeline rejects ("Unsupported model type"). This is the approach the model's own web demo uses.
//  - "pipeline": the stock "background-removal" pipeline (works for models such as Xenova/modnet).
// Each is tried on WebGPU (if available) and then on WASM. Every failure is recorded so the app can show the real reason.
// Any overall failure makes the caller keep the original photo, so adding items is never blocked.

import { effectiveBgHost, hostEnv } from "./bgmodel";

export type BgStatus = (msg: string) => void;

export interface BgStrategy {
  kind: "model" | "pipeline";
  device: "webgpu" | "wasm";
  dtype: "fp32" | "q8";
}

export interface BgAttempt {
  strategy: string;
  ok: boolean;
  ms: number;
  error?: string;
}

export class BgRemovalError extends Error {
  attempts: BgAttempt[];
  constructor(message: string, attempts: BgAttempt[]) {
    super(message);
    this.name = "BgRemovalError";
    this.attempts = attempts;
  }
}

export const strategyName = (s: BgStrategy) => `${s.kind}/${s.device}/${s.dtype}`;

/** Order in which to try loading strategies for a model id. Pure, so it can be unit tested. */
export function listStrategies(modelId: string, hasWebGPU: boolean, hosted = false): BgStrategy[] {
  const rmbg = /rmbg/i.test(modelId);
  const out: BgStrategy[] = [];
  const add = (kind: BgStrategy["kind"], device: BgStrategy["device"], dtype: BgStrategy["dtype"]) => out.push({ kind, device, dtype });
  if (rmbg && hosted) {
    // The self-hosted copy only holds the small 8-bit file (about 44 MB), so only that is tried.
    add("model", "wasm", "q8");
    if (hasWebGPU) add("model", "webgpu", "q8");
    add("pipeline", "wasm", "q8");
  } else if (rmbg) {
    if (hasWebGPU) add("model", "webgpu", "fp32");
    add("model", "wasm", "fp32");
    add("pipeline", "wasm", "fp32");
    add("model", "wasm", "q8"); // smaller download / memory, for phones
  } else {
    if (hasWebGPU) add("pipeline", "webgpu", "fp32");
    add("pipeline", "wasm", "fp32");
    add("pipeline", "wasm", "q8");
  }
  return out;
}

/** One short line per failed attempt, for the UI. */
export function summariseAttempts(attempts: BgAttempt[]): string {
  const failed = attempts.filter((a) => !a.ok);
  if (!failed.length) return "";
  return failed.map((a) => `${a.strategy}: ${a.error ?? "failed"}`).join(" | ");
}

const shortError = (e: unknown) => {
  const msg = e instanceof Error ? e.message : String(e);
  return msg.replace(/\s+/g, " ").slice(0, 200);
};

interface Engine {
  run(source: HTMLCanvasElement): Promise<HTMLCanvasElement>;
}

const engines = new Map<string, Promise<Engine>>(); // key: model + strategy, only successful loads stay
const dead = new Map<string, string>(); // strategies that failed this session (not retried for every photo)
let lastAttempts: BgAttempt[] = [];
let lastWorking = "";

export function getBgDiagnostics() {
  return { attempts: [...lastAttempts], working: lastWorking };
}

/** Forget cached engines and failures (used by "Test background removal"). */
export function resetBackgroundRemoval() {
  engines.clear();
  dead.clear();
  lastAttempts = [];
  lastWorking = "";
}

type Progress = (e: { status?: string; progress?: number }) => void;

/** Point Transformers.js at the self-hosted model address when one is set (otherwise it keeps Hugging Face). */
async function applyHost() {
  const t = await import("@huggingface/transformers");
  const cfg = hostEnv(effectiveBgHost());
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const env: any = t.env;
  if (cfg) {
    env.remoteHost = cfg.remoteHost;
    env.remotePathTemplate = cfg.remotePathTemplate;
  } else {
    env.remoteHost = "https://huggingface.co/";
    env.remotePathTemplate = "{model}/resolve/{revision}/";
  }
}

async function loadPipelineEngine(modelId: string, s: BgStrategy, progress: Progress): Promise<Engine> {
  await applyHost();
  const { pipeline } = await import("@huggingface/transformers");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const seg: any = await (pipeline as any)("background-removal", modelId, {
    device: s.device,
    dtype: s.dtype,
    progress_callback: progress,
  });
  return {
    async run(source) {
      const res = await seg(source.toDataURL("image/jpeg", 0.92));
      if (res.channels !== 4) throw new Error("Background removal returned no alpha channel");
      const out = document.createElement("canvas");
      out.width = res.width;
      out.height = res.height;
      out
        .getContext("2d")!
        .putImageData(new ImageData(new Uint8ClampedArray(res.data) as unknown as Uint8ClampedArray<ArrayBuffer>, res.width, res.height), 0, 0);
      return out;
    },
  };
}

const RMBG_PREPROCESS = {
  do_normalize: true,
  do_pad: false,
  do_rescale: true,
  do_resize: true,
  image_mean: [0.5, 0.5, 0.5],
  feature_extractor_type: "ImageFeatureExtractor",
  image_std: [1, 1, 1],
  resample: 2,
  rescale_factor: 0.00392156862745098,
  size: { width: 1024, height: 1024 },
};

async function loadModelEngine(modelId: string, s: BgStrategy, progress: Progress): Promise<Engine> {
  await applyHost();
  const { AutoModel, AutoProcessor, RawImage } = await import("@huggingface/transformers");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const T: any = { AutoModel, AutoProcessor, RawImage };
  const model = await T.AutoModel.from_pretrained(modelId, {
    config: { model_type: "custom" },
    device: s.device,
    dtype: s.dtype,
    progress_callback: progress,
  });
  const processor = await T.AutoProcessor.from_pretrained(modelId, { config: RMBG_PREPROCESS });
  return {
    async run(source) {
      const image = T.RawImage.fromCanvas(source);
      const { pixel_values } = await processor(image);
      const inputName: string = model?.sessions?.model?.inputNames?.[0] ?? "input";
      const outputs = await model({ [inputName]: pixel_values });
      const first = outputs.output ?? outputs[Object.keys(outputs)[0]];
      if (!first) throw new Error("The model returned no output");
      const t0 = first[0];
      // The model normally outputs 0..1 already; guard against raw logits.
      if (t0.data.some((x: number) => x < -1e-5 || x > 1 + 1e-5)) t0.sigmoid_();
      const mask = await T.RawImage.fromTensor(t0.mul(255).to("uint8")).resize(image.width, image.height);
      const out = document.createElement("canvas");
      out.width = image.width;
      out.height = image.height;
      const ctx = out.getContext("2d")!;
      ctx.drawImage(source, 0, 0, image.width, image.height);
      const px = ctx.getImageData(0, 0, image.width, image.height);
      const md: ArrayLike<number> = mask.data;
      const stride = mask.channels ?? 1;
      for (let i = 0; i < image.width * image.height; i++) px.data[i * 4 + 3] = md[i * stride];
      ctx.putImageData(px, 0, 0);
      return out;
    },
  };
}

/** navigator.gpu can exist without a usable GPU (blocked, headless, old driver), so ask for a real adapter. */
async function detectWebGPU(): Promise<boolean> {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const gpu = typeof navigator !== "undefined" ? (navigator as any).gpu : undefined;
    return !!(gpu && (await gpu.requestAdapter()));
  } catch {
    return false;
  }
}

/**
 * Returns an RGBA canvas with the background made transparent.
 * Throws BgRemovalError (with the reason for every strategy that failed) if nothing works.
 */
export async function removeBackground(source: HTMLCanvasElement, modelId: string, onStatus?: BgStatus): Promise<HTMLCanvasElement> {
  const hasWebGPU = await detectWebGPU();
  const hosted = effectiveBgHost() !== "";
  const strategies = listStrategies(modelId, hasWebGPU, hosted);
  const attempts: BgAttempt[] = [];
  const progress: Progress = (e) => {
    if (e.status === "progress" && typeof e.progress === "number") onStatus?.(`Downloading model… ${Math.round(e.progress)}%`);
  };

  for (const s of strategies) {
    const name = strategyName(s);
    const key = `${modelId}::${hosted ? "hosted" : "hf"}::${name}`;
    const deadReason = dead.get(key);
    if (deadReason !== undefined) {
      attempts.push({ strategy: name, ok: false, ms: 0, error: deadReason });
      continue;
    }
    const t0 = performance.now();
    try {
      onStatus?.(`Loading background-removal model (${name})…`);
      if (!engines.has(key)) engines.set(key, (s.kind === "model" ? loadModelEngine : loadPipelineEngine)(modelId, s, progress));
      const engine = await engines.get(key)!;
      onStatus?.("Removing background…");
      const out = await engine.run(source);
      attempts.push({ strategy: name, ok: true, ms: Math.round(performance.now() - t0) });
      lastAttempts = attempts;
      lastWorking = name;
      return out;
    } catch (e) {
      const reason = shortError(e);
      engines.delete(key);
      dead.set(key, reason);
      attempts.push({ strategy: name, ok: false, ms: Math.round(performance.now() - t0), error: reason });
      console.warn(`Background removal strategy ${name} failed`, e);
    }
  }
  lastAttempts = attempts;
  throw new BgRemovalError(summariseAttempts(attempts) || "No background-removal strategy available", attempts);
}
