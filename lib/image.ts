/* Photo sizing. Phone photos are far larger than the server's 4.5 MB request limit, so the browser shrinks them first. */

/** Largest base64 payload the photo route accepts. Leaves headroom under the 4.5 MB request limit. */
export const MAX_BASE64_CHARS = 4_000_000;

export function tooLarge(base64: string): boolean {
  return base64.length > MAX_BASE64_CHARS;
}

/** The most one photo may weigh when it is sent, so that two of them fit in one request. */
export const PHOTO_CHARS = 1_950_000;

/*
 * The most detail the photo model reads. Anything past either limit is shrunk on Anthropic's side before the model sees
 * it, so sending more only costs time. https://platform.claude.com/docs/en/build-with-claude/vision
 */
const READER_EDGE = 2576;
const READER_TOKENS = 4784;
const readerTokens = (w: number, h: number) => Math.ceil(w / 28) * Math.ceil(h / 28);

/** Scale a size down so its longer side is at most `max`. Never scales up. */
export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  const longest = Math.max(w, h);
  if (longest <= max) return { w, h };
  const scale = max / longest;
  return { w: Math.round(w * scale), h: Math.round(h * scale) };
}

/** The largest size, no bigger than the photo itself, that the photo model reads in full. */
export function fitForReader(w: number, h: number): { w: number; h: number } {
  const longest = Math.max(w, h);
  let edge = Math.min(longest, READER_EDGE);
  let at = fitWithin(w, h, edge);
  while (readerTokens(at.w, at.h) > READER_TOKENS) at = fitWithin(w, h, (edge -= 4));
  return at;
}

/**
 * Save a photo so that it weighs no more than `limit`. It is saved more tightly first, because that costs less detail
 * than making it smaller. `encode` returns the photo as base64 at a size and a quality.
 */
export function squeeze(size: { w: number; h: number }, encode: (w: number, h: number, quality: number) => string, limit = PHOTO_CHARS): string {
  let out = "";
  for (const quality of [0.8, 0.7, 0.6]) {
    out = encode(size.w, size.h, quality);
    if (out.length <= limit) return out;
  }
  for (let scale = 0.85; scale > 0.1; scale *= 0.85) {
    out = encode(Math.round(size.w * scale), Math.round(size.h * scale), 0.7);
    if (out.length <= limit) break;
  }
  return out;
}

/** Browser only. Returns a JPEG at the most detail the photo model reads, light enough to send. */
export async function resizeToJpeg(file: Blob): Promise<{ mediaType: string; base64: string }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");
  const base64 = squeeze(fitForReader(bitmap.width, bitmap.height), (w, h, quality) => {
    // Setting a canvas's size clears it, so the photo is drawn again only when the size has changed.
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bitmap, 0, 0, w, h);
    }
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    return dataUrl.slice(dataUrl.indexOf(",") + 1);
  });
  bitmap.close();
  return { mediaType: "image/jpeg", base64 };
}
