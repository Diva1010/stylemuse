import { describe, expect, it } from "vitest";
import { pickImage } from "./trendimage";

describe("trend image", () => {
  it("skips tiny, banner-shaped and non-https pictures", () => {
    const r = pickImage([
      { imageUrl: "http://a/1.jpg", imageWidth: 800, imageHeight: 900 },
      { imageUrl: "https://a/2.jpg", imageWidth: 120, imageHeight: 120 },
      { imageUrl: "https://a/3.jpg", imageWidth: 1600, imageHeight: 400 },
      { imageUrl: "https://a/4.jpg", imageWidth: 800, imageHeight: 1000, title: "Plaid layering" },
    ]);
    expect(r?.image).toBe("https://a/4.jpg");
  });
  it("returns null when nothing fits", () => {
    expect(pickImage([])).toBeNull();
  });
});
