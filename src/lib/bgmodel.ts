/**
 * Where the background-removal model is downloaded from.
 *
 * Hugging Face does not answer browser requests from other websites with the CORS header the browser needs, so on a hosted site the
 * download is blocked. The fix is to serve a copy of the model from your own public storage (see the deploy guide). Paste its address
 * below ONCE; every visitor then gets background removal with no setup. Leave it empty to use Hugging Face (fine on localhost).
 *
 * The files must sit at  <address>/<model id>/...  for example
 *   https://pub-xxxx.r2.dev/briaai/RMBG-1.4/config.json
 *   https://pub-xxxx.r2.dev/briaai/RMBG-1.4/preprocessor_config.json
 *   https://pub-xxxx.r2.dev/briaai/RMBG-1.4/onnx/model_quantized.onnx
 * The model's licence (RMBG-1.4: non-commercial) applies to the copy you host.
 */
export const BG_MODEL_HOST = "https://diva1010.github.io/stylemuse-model/";

let override = "";
/** The optional Settings override (empty = use BG_MODEL_HOST). */
export const setBgHostOverride = (host: string | undefined) => {
  override = (host ?? "").trim();
};

/** The address in effect, always ending in "/", or "" for Hugging Face. */
export function effectiveBgHost(): string {
  const raw = (override || BG_MODEL_HOST).trim();
  if (!/^https:\/\//i.test(raw)) return "";
  return raw.endsWith("/") ? raw : `${raw}/`;
}

/** Transformers.js settings for a host: files live at <host><model id>/<file>, with no "resolve/main". */
export function hostEnv(host: string): { remoteHost: string; remotePathTemplate: string } | null {
  return host ? { remoteHost: host, remotePathTemplate: "{model}/" } : null;
}
