import { defineConfig, type Plugin } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

/**
 * transformers.js loads the ONNX runtime .wasm (about 27 MB) from the jsDelivr CDN at runtime, so the copy Vite bundles is never
 * requested. Leaving it out keeps the build small and under Cloudflare Pages' 25 MiB per-file limit.
 */
const dropBundledWasm = (): Plugin => ({
  name: "drop-bundled-ort-wasm",
  apply: "build",
  generateBundle(_options, bundle) {
    for (const name of Object.keys(bundle)) if (name.endsWith(".wasm")) delete bundle[name];
  },
});

export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss(), dropBundledWasm()],
  server: { host: true },
  test: { environment: "node", include: ["src/**/*.test.ts"] },
});
