import { describe, expect, it } from "vitest";
import { detectCorners } from "@/components/scanner/detect-corners";
import { enhance } from "@/components/scanner/enhance";
import { applyHomography, homography, isConvex, orderCorners, outputSize, warpPerspective, type Quad } from "@/components/scanner/perspective";

const rect: Quad = [
  { x: 0, y: 0 },
  { x: 100, y: 0 },
  { x: 100, y: 50 },
  { x: 0, y: 50 },
];

describe("perspective maths", () => {
  it("orders scattered corners clockwise from the top left", () => {
    const ordered = orderCorners([rect[2], rect[0], rect[3], rect[1]]);
    expect(ordered).toEqual(rect);
  });

  it("maps source corners onto destination corners", () => {
    const skew: Quad = [
      { x: 10, y: 5 },
      { x: 90, y: 12 },
      { x: 95, y: 70 },
      { x: 4, y: 60 },
    ];
    const h = homography(skew, rect)!;
    skew.forEach((p, i) => {
      const q = applyHomography(h, p);
      expect(q.x).toBeCloseTo(rect[i].x, 6);
      expect(q.y).toBeCloseTo(rect[i].y, 6);
    });
  });

  it("sizes the output from the longest opposite edges and caps it", () => {
    expect(outputSize(rect)).toEqual({ width: 100, height: 50 });
    expect(outputSize(rect, 50)).toEqual({ width: 50, height: 25 });
  });

  it("rejects non-convex quads", () => {
    expect(isConvex(rect)).toBe(true);
    expect(isConvex([rect[0], rect[1], { x: 10, y: 10 }, rect[3]])).toBe(false);
  });

  it("crops a rotated rectangle back to an upright one", () => {
    const size = 40;
    const data = new Uint8ClampedArray(size * size * 4).fill(255);
    for (let y = 10; y < 30; y++) for (let x = 10; x < 30; x++) data.set([200, 0, 0, 255], (y * size + x) * 4);
    const quad: Quad = [
      { x: 10, y: 10 },
      { x: 29, y: 10 },
      { x: 29, y: 29 },
      { x: 10, y: 29 },
    ];
    const out = warpPerspective({ data, width: size, height: size }, quad, 20, 20)!;
    for (let i = 0; i < out.data.length; i += 4) expect(out.data[i + 1]).toBe(0);
  });
});

describe("corner detection and enhance", () => {
  function page(width: number, height: number) {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const inside = x >= 20 && x < 80 && y >= 15 && y < 85;
        data.set(inside ? [240, 240, 235, 255] : [40, 40, 40, 255], (y * width + x) * 4);
      }
    }
    return data;
  }

  it("finds a bright page on a dark table", () => {
    const quad = detectCorners(page(100, 100), 100, 100)!;
    expect(quad).not.toBeNull();
    expect(quad[0].x).toBeCloseTo(0.2, 1);
    expect(quad[0].y).toBeCloseTo(0.15, 1);
    expect(quad[2].x).toBeCloseTo(0.79, 1);
    expect(quad[2].y).toBeCloseTo(0.84, 1);
  });

  it("returns null when nothing stands out", () => {
    expect(detectCorners(new Uint8ClampedArray(50 * 50 * 4).fill(128), 50, 50)).toBeNull();
  });

  it("produces a binary image in black and white mode", () => {
    const out = enhance({ data: page(40, 40), width: 40, height: 40 }, "bw");
    for (let i = 0; i < out.data.length; i += 4) expect([0, 255]).toContain(out.data[i]);
  });
});
