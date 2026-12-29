import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { clampTilt, frameFor, gazeFrame, hitsPicture, MAX_TILT, outfitFor, outfitUrls, posesFor } from "./art";

const LOOKS = [null, "work", "casual", "suit", "dress", "luxury"] as const;

describe("the picture person", () => {
  it("wears winter clothes and the beanie by default, and each look its own body without it", () => {
    expect(outfitFor(null)).toEqual({ body: "winter", hat: "beanie" });
    for (const look of LOOKS.slice(1)) expect(outfitFor(look)).toEqual({ body: look, hat: "bare" });
  });

  it("only sips in winter clothes", () => {
    expect(posesFor("winter")).toContain("sip");
    for (const look of LOOKS.slice(1)) expect(posesFor(look!)).toEqual(["idle", "wave"]);
  });

  it("picks the head for what is happening", () => {
    expect(frameFor("shocked", 0.5, true, "look-left")).toBe("hit");
    expect(frameFor("shake", 0.2, false, "idle")).toBe("blink");
    expect(frameFor("shake", 0.8, false, "idle")).toBe("idle");
    expect(frameFor("cheer", 0.5, true, "idle")).toBe("laugh");
    expect(frameFor("laugh", 0.5, false, "look-right")).toBe("laugh");
    expect(frameFor("smile", 0.5, false, "look-right")).toBe("smile");
    expect(frameFor("tilt", 0.5, false, "idle")).toBe("smile");
    expect(frameFor("idle", 0.5, true, "look-left")).toBe("blink");
    expect(frameFor("idle", 0.5, false, "look-left")).toBe("look-left");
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
