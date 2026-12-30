/** A small copy of the person's own photo, to show while it is read and beside its answer. */
export interface PhotoThumb {
  url: string;
  w: number;
  h: number;
}

/** The longest side of the copy. Sharp on a phone held close, and small enough to keep in memory. */
const SIDE = 720;

/** The middle of a photo, no taller than it is wide, and no wider than twice its height. */
export function cropBox(w: number, h: number): { x: number; y: number; w: number; h: number } {
  const cw = Math.min(w, h * 2);
  const ch = Math.min(h, w);
  return { x: (w - cw) / 2, y: (h - ch) / 2, w: cw, h: ch };
}

/**
 * Makes the copy on the phone. It is shown on this page and nowhere else, and is gone when the page is. Null when the phone
 * can't open the picture: the read goes on without it.
 */
export async function photoThumb(file: File): Promise<PhotoThumb | null> {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const c = cropBox(img.naturalWidth, img.naturalHeight);
    const scale = Math.min(1, SIDE / c.w);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(c.w * scale);
    canvas.height = Math.round(c.h * scale);
    const pen = canvas.getContext("2d");
    if (!pen || !canvas.width || !canvas.height) return null;
    pen.drawImage(img, c.x, c.y, c.w, c.h, 0, 0, canvas.width, canvas.height);
    return { url: canvas.toDataURL("image/jpeg", 0.82), w: canvas.width, h: canvas.height };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(src);
  }
}
