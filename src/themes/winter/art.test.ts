import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { clampTilt, gazeFrame, hitsPicture, MAX_TILT, outfitFor, outfitUrls } from "./art";

const LOOKS = [null, "work", "casual", "suit", "dress", "luxury"] as const;

describe("the picture person", () => {
  it("wears winter clothes and the beanie by default, and casual for looks with no picture yet", () => {
    expect(outfitFor(null)).toEqual({ body: "winter", hat: "beanie" });
    for (const look of LOOKS.slice(1)) expect(outfitFor(look)).toEqual({ body: "casual", hat: "bare" });
  });

  it("only asks for pictures that exist, within their size limits", () => {
    for (const look of LOOKS) {
      for (const url of outfitUrls(look, "public/")) {
        expect(existsSync(url), url).toBe(true);
        expect(readFileSync(url).length, url).toBeLessThanOrEqual(url.includes("/head/") ? 70_000 : 80_000);
      }
    }
  });

  it("matches the layout the build script wrote", () => {
    const rig = JSON.parse(readFileSync("public/art/character/woman/rig.json", "utf8"));
    expect(rig.body).toEqual([600, 1020]);
    for (const look of Object.values(rig.looks) as { neck: number[] }[]) expect(look.neck).toEqual([300, 250]);
  });

  it("never tilts the head past the cap", () => {
    expect([clampTilt(20), clampTilt(-20), clampTilt(1)]).toEqual([MAX_TILT, -MAX_TILT, 1]);
  });

  it("looks towards the pointer without flickering at the edge", () => {
    expect(gazeFrame(-90, "idle")).toBe("look-left");
    expect(gazeFrame(90, "idle")).toBe("look-right");
    expect(gazeFrame(50, "idle")).toBe("idle");
    expect(gazeFrame(50, "look-right")).toBe("look-right");
    expect(gazeFrame(10, "look-left")).toBe("idle");
  });

  it("is hit on the head and body, not beside them", () => {
    expect(hitsPicture(100, 50, 0)).toBe(true);
    expect(hitsPicture(100, 220, 0)).toBe(true);
    expect(hitsPicture(20, 220, 0)).toBe(false);
  });
});
