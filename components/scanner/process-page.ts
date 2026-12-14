import { DEFAULT_QUAD, detectCorners } from "@/components/scanner/detect-corners";
import { enhance, type EnhanceMode } from "@/components/scanner/enhance";
import { outputSize, warpPerspective, type Quad } from "@/components/scanner/perspective";

export const SOURCE_MAX_SIDE = 2000;
const OUTPUT_MAX_SIDE = 1800;
const DETECT_SIDE = 320;

function canvasOf(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function toBlob(canvas: HTMLCanvasElement, quality = 0.88) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't encode the page."))), "image/jpeg", quality);
  });
}

export async function canvasFromFile(file: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const scale = Math.min(1, SOURCE_MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = canvasOf(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    bitmap.close();
  }
}

export function findCorners(source: HTMLCanvasElement): Quad {
  const scale = DETECT_SIDE / Math.max(source.width, source.height);
  const small = canvasOf(Math.max(8, Math.round(source.width * scale)), Math.max(8, Math.round(source.height * scale)));
  const context = small.getContext("2d");
  if (!context) return DEFAULT_QUAD;
  context.drawImage(source, 0, 0, small.width, small.height);
  const { data } = context.getImageData(0, 0, small.width, small.height);
  return detectCorners(data, small.width, small.height) ?? DEFAULT_QUAD;
}

export async function renderPage(source: HTMLCanvasElement, quad: Quad, mode: EnhanceMode, rotate: number): Promise<Blob> {
  const context = source.getContext("2d");
  if (!context) throw new Error("Couldn't read the photo.");
  const pixels = context.getImageData(0, 0, source.width, source.height);
  const absolute = quad.map((p) => ({ x: p.x * (source.width - 1), y: p.y * (source.height - 1) })) as Quad;
  const { width, height } = outputSize(absolute, OUTPUT_MAX_SIDE);
  const warped = warpPerspective(pixels, absolute, width, height);
  if (!warped) throw new Error("Those corners don't form a page. Adjust them and try again.");
  const finished = enhance(warped, mode);
  const flat = canvasOf(width, height);
  flat.getContext("2d")?.putImageData(new ImageData(finished.data as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0);
  if (rotate % 360 === 0) return toBlob(flat);
  const turned = rotate % 180 !== 0;
  const out = canvasOf(turned ? height : width, turned ? width : height);
  const ctx = out.getContext("2d");
  if (!ctx) throw new Error("Couldn't rotate the page.");
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate((rotate * Math.PI) / 180);
  ctx.drawImage(flat, -width / 2, -height / 2);
  return toBlob(out);
}
