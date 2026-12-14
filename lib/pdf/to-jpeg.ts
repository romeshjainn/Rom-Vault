import { imagesToPdf, type PdfPage } from "@/lib/pdf/images-to-pdf";

const MAX_SIDE_PX = 2480;
const QUALITY = 0.85;

function canvasToBlob(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't encode the image."))), "image/jpeg", quality);
  });
}

async function decode(blob: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob);
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() };
    } catch {}
  }
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, close: () => undefined };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function blobToPdfPage(blob: Blob, rotate = 0): Promise<PdfPage> {
  const image = await decode(blob);
  try {
    const scale = Math.min(1, MAX_SIDE_PX / Math.max(image.width, image.height));
    const w = Math.max(1, Math.round(image.width * scale));
    const h = Math.max(1, Math.round(image.height * scale));
    const turned = rotate % 180 !== 0;
    const canvas = document.createElement("canvas");
    canvas.width = turned ? h : w;
    canvas.height = turned ? w : h;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Couldn't prepare the image.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate((rotate * Math.PI) / 180);
    context.drawImage(image.source, -w / 2, -h / 2, w, h);
    const jpeg = new Uint8Array(await (await canvasToBlob(canvas, QUALITY)).arrayBuffer());
    return { jpeg, width: canvas.width, height: canvas.height };
  } finally {
    image.close();
  }
}

export async function buildPdf(images: { blob: Blob; rotate?: number }[]): Promise<Blob> {
  const pages: PdfPage[] = [];
  for (const image of images) pages.push(await blobToPdfPage(image.blob, image.rotate ?? 0));
  return new Blob([imagesToPdf(pages) as BlobPart], { type: "application/pdf" });
}
