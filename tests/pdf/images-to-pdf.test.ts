import { describe, expect, it } from "vitest";
import { imagesToPdf, jpegSize, pageBox } from "@/lib/pdf/images-to-pdf";

function fakeJpeg(width: number, height: number, extra = 10) {
  const body = new Uint8Array(extra).fill(7);
  const header = [0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
  return new Uint8Array([...header, ...body, 0xff, 0xd9]);
}

const latin1 = (bytes: Uint8Array) => Array.from(bytes, (b) => String.fromCharCode(b)).join("");

describe("jpegSize", () => {
  it("reads the frame header", () => {
    expect(jpegSize(fakeJpeg(640, 480))).toEqual({ width: 640, height: 480 });
    expect(jpegSize(new Uint8Array([1, 2, 3, 4]))).toBeNull();
  });
});

describe("imagesToPdf", () => {
  const pdf = imagesToPdf(
    [
      { jpeg: fakeJpeg(1000, 2000), width: 1000, height: 2000 },
      { jpeg: fakeJpeg(800, 600), width: 800, height: 600 },
    ],
    { createdAt: new Date(Date.UTC(2026, 0, 2, 3, 4, 5)) },
  );
  const text = latin1(pdf);

  it("has header, trailer and one page per image", () => {
    expect(text.startsWith("%PDF-1.4\n")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(text).toContain("/Count 2");
    expect(text.match(/\/Type \/Page /g)).toHaveLength(2);
    expect(text.match(/\/Filter \/DCTDecode/g)).toHaveLength(2);
    expect(text).toContain("/CreationDate (D:20260102030405Z)");
  });

  it("scales pages to A4 height keeping the aspect ratio", () => {
    expect(pageBox(1000, 2000)).toEqual({ w: 421, h: 842 });
    expect(text).toContain("/MediaBox [0 0 421 842]");
    expect(text).toContain("/MediaBox [0 0 842 632]");
  });

  it("writes an xref table whose offsets point at the objects", () => {
    const start = Number(/startxref\n(\d+)\n/.exec(text)![1]);
    expect(text.slice(start, start + 4)).toBe("xref");
    const entries = text.slice(start).split("\n").slice(3).filter((line) => /^\d{10} 00000 n $/.test(line));
    expect(entries.length).toBe(Number(/\/Size (\d+)/.exec(text)![1]) - 1);
    entries.forEach((entry, index) => {
      expect(text.slice(Number(entry.slice(0, 10))).startsWith(`${index + 1} 0 obj`)).toBe(true);
    });
  });

  it("declares exact stream lengths for the images", () => {
    const jpeg = fakeJpeg(800, 600);
    const match = new RegExp(`/Length ${jpeg.length} >>\\nstream\\n`).exec(text);
    expect(match).not.toBeNull();
    const at = match!.index + match![0].length;
    expect(text.slice(at + jpeg.length, at + jpeg.length + 10)).toBe("\nendstream");
  });

  it("rejects an empty page list", () => {
    expect(() => imagesToPdf([])).toThrow();
  });
});
