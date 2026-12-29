import { afterEach, describe, expect, it } from "vitest";
import { BG_MODEL_HOST, effectiveBgHost, hostEnv, setBgHostOverride } from "./bgmodel";
import { listStrategies, strategyName } from "./bgremoval";

afterEach(() => setBgHostOverride(""));

describe("model host", () => {
  it("uses the built-in host unless Settings overrides it, and always ends with a slash", () => {
    expect(BG_MODEL_HOST).toMatch(/^https:\/\/.+\/$/);
    expect(effectiveBgHost()).toBe(BG_MODEL_HOST);
    setBgHostOverride("https://pub-1.r2.dev");
    expect(effectiveBgHost()).toBe("https://pub-1.r2.dev/");
    setBgHostOverride("https://pub-1.r2.dev/models/");
    expect(effectiveBgHost()).toBe("https://pub-1.r2.dev/models/");
  });
  it("ignores addresses that are not https", () => {
    // an unusable override means Hugging Face, not a silent switch back to the built-in host
    setBgHostOverride("http://example.com");
    expect(effectiveBgHost()).toBe("");
    setBgHostOverride("pub-1.r2.dev");
    expect(effectiveBgHost()).toBe("");
  });
  it("maps files to <host><model id>/<file> with no resolve/main", () => {
    expect(hostEnv("")).toBeNull();
    const c = hostEnv("https://pub-1.r2.dev/")!;
    expect(c.remoteHost + c.remotePathTemplate.replaceAll("{model}", "briaai/RMBG-1.4") + "config.json").toBe("https://pub-1.r2.dev/briaai/RMBG-1.4/config.json");
  });
  it("a hosted RMBG only tries the 8-bit file; CPU first, GPU second", () => {
    expect(listStrategies("briaai/RMBG-1.4", true, true).map(strategyName)).toEqual(["model/wasm/q8", "model/webgpu/q8", "pipeline/wasm/q8"]);
    expect(listStrategies("briaai/RMBG-1.4", false, true).map(strategyName)).toEqual(["model/wasm/q8", "pipeline/wasm/q8"]);
    expect(listStrategies("briaai/RMBG-1.4", true).map(strategyName)).toContain("model/webgpu/fp32");
  });
});
