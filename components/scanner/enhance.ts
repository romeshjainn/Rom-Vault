import type { Pixels } from "@/components/scanner/perspective";

export type EnhanceMode = "color" | "grayscale" | "bw";

export const enhanceLabels: Record<EnhanceMode, string> = { color: "Colour", grayscale: "Greyscale", bw: "Black and white" };

function stretch(values: Uint8Array, lowPct = 0.01, highPct = 0.99) {
  const hist = new Array<number>(256).fill(0);
  for (const value of values) hist[value]++;
  let acc = 0;
  let low = 0;
  let high = 255;
  for (let i = 0; i < 256; i++) {
    acc += hist[i];
    if (acc >= values.length * lowPct) {
      low = i;
      break;
    }
  }
  acc = 0;
  for (let i = 0; i < 256; i++) {
    acc += hist[i];
    if (acc >= values.length * highPct) {
      high = i;
      break;
    }
  }
  return { low, span: Math.max(1, high - low) };
}

export function enhance(pixels: Pixels, mode: EnhanceMode): Pixels {
  const { data, width, height } = pixels;
  const out = new Uint8ClampedArray(data.length);
  const gray = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) gray[i] = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;

  if (mode === "color") {
    const { low, span } = stretch(gray);
    for (let p = 0; p < data.length; p += 4) {
      for (let c = 0; c < 3; c++) out[p + c] = ((data[p + c] - low) * 255) / span;
      out[p + 3] = 255;
    }
    return { data: out, width, height };
  }

  if (mode === "grayscale") {
    const { low, span } = stretch(gray);
    for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
      const v = ((gray[i] - low) * 255) / span;
      out[p] = out[p + 1] = out[p + 2] = v;
      out[p + 3] = 255;
    }
    return { data: out, width, height };
  }

  const stride = width + 1;
  const integral = new Float64Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += gray[y * width + x];
      integral[(y + 1) * stride + x + 1] = integral[y * stride + x + 1] + row;
    }
  }
  const radius = Math.max(8, Math.round(Math.min(width, height) / 16));
  for (let y = 0; y < height; y++) {
    const ya = Math.max(0, y - radius);
    const yb = Math.min(height, y + radius + 1);
    for (let x = 0; x < width; x++) {
      const xa = Math.max(0, x - radius);
      const xb = Math.min(width, x + radius + 1);
      const sum = integral[yb * stride + xb] - integral[ya * stride + xb] - integral[yb * stride + xa] + integral[ya * stride + xa];
      const mean = sum / ((xb - xa) * (yb - ya));
      const v = gray[y * width + x] < mean * 0.9 ? 0 : 255;
      const p = (y * width + x) * 4;
      out[p] = out[p + 1] = out[p + 2] = v;
      out[p + 3] = 255;
    }
  }
  return { data: out, width, height };
}
