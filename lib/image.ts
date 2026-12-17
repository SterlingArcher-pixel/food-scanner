/* Photo sizing. Phone photos are far larger than the server's 4.5 MB request limit, so the browser shrinks them first. */

/** Largest base64 payload the photo route accepts. Leaves headroom under the 4.5 MB request limit. */
export const MAX_BASE64_CHARS = 4_000_000;

export function tooLarge(base64: string): boolean {
  return base64.length > MAX_BASE64_CHARS;
}

/** Scale a size down so its longer side is at most `max`. Never scales up. */
export function fitWithin(w: number, h: number, max: number): { w: number; h: number } {
  const longest = Math.max(w, h);
  if (longest <= max) return { w, h };
  const scale = max / longest;
  return { w: Math.round(w * scale), h: Math.round(h * scale) };
}

/** Browser only. Returns a JPEG no longer than 1600 px on its long side. */
export async function resizeToJpeg(file: Blob): Promise<{ mediaType: string; base64: string }> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const { w, h } = fitWithin(bitmap.width, bitmap.height, 1600);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas unavailable");
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
  return { mediaType: "image/jpeg", base64: dataUrl.slice(dataUrl.indexOf(",") + 1) };
}
