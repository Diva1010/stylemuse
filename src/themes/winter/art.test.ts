import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lookFor } from "../wear";
import { characterFor, clampTilt, frameFor, gazeFrame, hitsPicture, loadOutfit, MAX_TILT, outfitFor, outfitUrls, posesFor } from "./art";

const LOOKS = [null, "work", "casual", "suit", "dress", "luxury"] as const;
const MAN_LOOKS = LOOKS.filter((l) => l !== "dress");
/** A loader for which the pictures matching `missing` are not there. */
const without = (missing?: RegExp) => async (url: string) => {
  if (missing?.test(url)) throw new Error("missing");
};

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
    for (const url of [...LOOKS.flatMap((l) => outfitUrls(l, "public/")), ...MAN_LOOKS.flatMap((l) => outfitUrls(l, "public/", "man"))]) {
        expect(existsSync(url), url).toBe(true);
        expect(readFileSync(url).length, url).toBeLessThanOrEqual(url.includes("/head/") ? 70_000 : 80_000);
    }
  });

  it("matches the layout the build script wrote", () => {
    for (const who of ["woman", "man"]) {
      const rig = JSON.parse(readFileSync(`public/art/character/${who}/rig.json`, "utf8"));
      expect(rig.body).toEqual([600, 1020]);
      for (const look of Object.values(rig.looks) as { neck: number[] }[]) expect(look.neck).toEqual([300, 250]);
    }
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

describe("who stands under the lamp", () => {
  it("is the man for menswear and the woman for everything else", () => {
    expect(characterFor("men")).toBe("man");
    for (const lens of ["women", "neutral", "all"] as const) expect(characterFor(lens)).toBe("woman");
  });

  it("never needs the dress for the man", () => {
    for (const card of ["work", "weekend", "date", "aes:Quiet Luxury"]) expect(lookFor(card, "men")).not.toBe("dress");
  });

  it("shows each look when its pictures are there", async () => {
    for (const look of MAN_LOOKS) expect(await loadOutfit("man", look, without(), "")).toEqual({ look, poses: posesFor(outfitFor(look).body) });
  });

  it("puts the man in his casual clothes when a look is missing, never in anyone else's pictures", async () => {
    for (const missing of [/man\/body\/suit\/idle/, /man\/body\/winter\/idle/, /man\/head\/beanie\/hit/]) {
      const asked: string[] = [];
      const load = (url: string) => (asked.push(url), without(missing)(url));
      const got = await loadOutfit("man", missing.source.includes("suit") ? "suit" : null, load, "");
      expect(got).toEqual({ look: "casual", poses: ["idle", "wave"] });
      expect(asked.filter((u) => u.includes("/woman/"))).toEqual([]);
    }
    expect((await loadOutfit("man", "dress", without(/dress/), ""))?.look).toBe("casual");
  });

  it("only drops the move when the man's wave or sip is missing", async () => {
    expect(await loadOutfit("man", "work", without(/work\/wave/), "")).toEqual({ look: "work", poses: ["idle"] });
    expect(await loadOutfit("man", null, without(/winter\/sip/), "")).toEqual({ look: null, poses: ["idle", "wave"] });
  });

  it("gives up when even the man's casual pictures are missing", async () => {
    expect(await loadOutfit("man", "work", without(/man\//), "")).toBeNull();
  });

  it("keeps the woman all or nothing, so that the drawn person can stand in", async () => {
    expect(await loadOutfit("woman", "work", without(/work\/wave/), "")).toBeNull();
    expect((await loadOutfit("woman", "work", without(), ""))?.look).toBe("work");
  });
});
