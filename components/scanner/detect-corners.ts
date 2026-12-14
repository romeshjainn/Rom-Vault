import { orderCorners, type Point, type Quad } from "@/components/scanner/perspective";

export const DEFAULT_QUAD: Quad = [
  { x: 0.06, y: 0.06 },
  { x: 0.94, y: 0.06 },
  { x: 0.94, y: 0.94 },
  { x: 0.06, y: 0.94 },
];

export function toGray(data: Uint8ClampedArray, width: number, height: number) {
  const gray = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) gray[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
  return gray;
}

export function otsu(gray: Uint8Array) {
  const hist = new Array<number>(256).fill(0);
  for (const value of gray) hist[value]++;
  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0;
  let weightB = 0;
  let best = 0;
  let threshold = 127;
  for (let i = 0; i < 256; i++) {
    weightB += hist[i];
    if (weightB === 0) continue;
    const weightF = total - weightB;
    if (weightF === 0) break;
    sumB += i * hist[i];
    const between = weightB * weightF * (sumB / weightB - (sum - sumB) / weightF) ** 2;
    if (between > best) {
      best = between;
      threshold = i;
    }
  }
  return threshold;
}

function blur(gray: Uint8Array, width: number, height: number) {
  const out = new Uint8Array(gray.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let total = 0;
      let count = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          total += gray[ny * width + nx];
          count++;
        }
      }
      out[y * width + x] = total / count;
    }
  }
  return out;
}

export function detectCorners(rgba: Uint8ClampedArray, width: number, height: number): Quad | null {
  const gray = blur(toGray(rgba, width, height), width, height);
  const threshold = otsu(gray);
  const x0 = Math.floor(width * 0.3);
  const x1 = Math.ceil(width * 0.7);
  const y0 = Math.floor(height * 0.3);
  const y1 = Math.ceil(height * 0.7);
  let light = 0;
  let centre = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      centre++;
      if (gray[y * width + x] > threshold) light++;
    }
  }
  const foregroundLight = light * 2 >= centre;
  const inside = (i: number) => (gray[i] > threshold) === foregroundLight;

  let seed = -1;
  let seedDistance = Infinity;
  const cx = width / 2;
  const cy = height / 2;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = y * width + x;
      if (!inside(i)) continue;
      const d = (x - cx) ** 2 + (y - cy) ** 2;
      if (d < seedDistance) {
        seedDistance = d;
        seed = i;
      }
    }
  }
  if (seed < 0) return null;

  const seen = new Uint8Array(width * height);
  const stack = new Int32Array(width * height);
  let top = 0;
  stack[top++] = seed;
  seen[seed] = 1;
  let area = 0;
  let tl: Point = { x: Infinity, y: Infinity };
  let br: Point = { x: -Infinity, y: -Infinity };
  let tr: Point = { x: -Infinity, y: Infinity };
  let bl: Point = { x: Infinity, y: -Infinity };
  let minSum = Infinity;
  let maxSum = -Infinity;
  let maxDiff = -Infinity;
  let minDiff = Infinity;
  while (top > 0) {
    const i = stack[--top];
    const x = i % width;
    const y = (i - x) / width;
    area++;
    const sum = x + y;
    const diff = x - y;
    if (sum < minSum) {
      minSum = sum;
      tl = { x, y };
    }
    if (sum > maxSum) {
      maxSum = sum;
      br = { x, y };
    }
    if (diff > maxDiff) {
      maxDiff = diff;
      tr = { x, y };
    }
    if (diff < minDiff) {
      minDiff = diff;
      bl = { x, y };
    }
    if (x > 0 && !seen[i - 1] && inside(i - 1)) {
      seen[i - 1] = 1;
      stack[top++] = i - 1;
    }
    if (x < width - 1 && !seen[i + 1] && inside(i + 1)) {
      seen[i + 1] = 1;
      stack[top++] = i + 1;
    }
    if (y > 0 && !seen[i - width] && inside(i - width)) {
      seen[i - width] = 1;
      stack[top++] = i - width;
    }
    if (y < height - 1 && !seen[i + width] && inside(i + width)) {
      seen[i + width] = 1;
      stack[top++] = i + width;
    }
  }
  const ratio = area / (width * height);
  if (ratio < 0.15 || ratio > 0.97) return null;
  const quad = orderCorners([tl, tr, br, bl]);
  return quad.map((p) => ({ x: p.x / (width - 1), y: p.y / (height - 1) })) as Quad;
}
