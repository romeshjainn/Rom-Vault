export type PdfPage = { jpeg: Uint8Array; width: number; height: number };

const MAX_SIDE_PT = 842;

const encoder = new TextEncoder();

export function jpegSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = bytes[i + 1];
    if (marker === 0xff) {
      i++;
      continue;
    }
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      i += 2;
      continue;
    }
    const length = (bytes[i + 2] << 8) | bytes[i + 3];
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) return { height: (bytes[i + 5] << 8) | bytes[i + 6], width: (bytes[i + 7] << 8) | bytes[i + 8] };
    i += 2 + length;
  }
  return null;
}

export function pageBox(width: number, height: number) {
  const scale = MAX_SIDE_PT / Math.max(width, height);
  return { w: Math.max(1, Math.round(width * scale)), h: Math.max(1, Math.round(height * scale)) };
}

function pdfDate(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `D:${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
}

export function imagesToPdf(pages: PdfPage[], options: { createdAt?: Date } = {}): Uint8Array {
  if (pages.length === 0) throw new Error("A PDF needs at least one page.");
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;

  const push = (chunk: Uint8Array) => {
    chunks.push(chunk);
    length += chunk.length;
  };
  const text = (value: string) => push(encoder.encode(value));
  const object = (id: number, body: () => void) => {
    offsets[id] = length;
    text(`${id} 0 obj\n`);
    body();
    text("endobj\n");
  };

  text("%PDF-1.4\n");
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

  const pageId = (index: number) => 3 + index * 3;
  const kids = pages.map((_, index) => `${pageId(index)} 0 R`).join(" ");
  const infoId = 3 + pages.length * 3;

  object(1, () => text("<< /Type /Catalog /Pages 2 0 R >>\n"));
  object(2, () => text(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>\n`));

  pages.forEach((page, index) => {
    const id = pageId(index);
    const { w, h } = pageBox(page.width, page.height);
    const content = `q ${w} 0 0 ${h} 0 0 cm /Im0 Do Q`;
    object(id, () =>
      text(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /Im0 ${id + 2} 0 R >> /ProcSet [/PDF /ImageC] >> /Contents ${id + 1} 0 R >>\n`),
    );
    object(id + 1, () => text(`<< /Length ${content.length} >>\nstream\n${content}\nendstream\n`));
    object(id + 2, () => {
      text(
        `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`,
      );
      push(page.jpeg);
      text("\nendstream\n");
    });
  });

  object(infoId, () => text(`<< /Producer (Vault) /CreationDate (${pdfDate(options.createdAt ?? new Date())}) >>\n`));

  const xrefAt = length;
  const count = infoId + 1;
  text(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let id = 1; id < count; id++) text(`${String(offsets[id]).padStart(10, "0")} 00000 n \n`);
  text(`trailer\n<< /Size ${count} /Root 1 0 R /Info ${infoId} 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}
