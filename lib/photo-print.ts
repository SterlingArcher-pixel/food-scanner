import { dither, DOTS, levels } from "@/lib/dither";

/** A photo as it is printed on the receipt. */
export interface PhotoPrint {
  url: string;
  w: number;
  h: number;
}

/**
 * Makes the receipt's black-dot copy of a photo. It is made on the phone, shown on this page and nowhere else, and is gone
 * when the page is. Null when the phone can't open the picture: the read goes on without it.
 */
export async function printPhoto(file: File): Promise<PhotoPrint | null> {
  const src = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    // A tall photo is trimmed top and bottom, so the receipt doesn't become one long picture.
    const crop = Math.min(img.naturalHeight, img.naturalWidth);
    const w = DOTS;
    const h = Math.round((DOTS * crop) / img.naturalWidth);
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const pen = canvas.getContext("2d", { willReadFrequently: true });
    if (!pen || !h) return null;
    pen.drawImage(img, 0, (img.naturalHeight - crop) / 2, img.naturalWidth, crop, 0, 0, w, h);
    const data = pen.getImageData(0, 0, w, h);
    const gray = new Uint8ClampedArray(w * h);
    for (let i = 0; i < gray.length; i++) gray[i] = 0.3 * data.data[i * 4] + 0.59 * data.data[i * 4 + 1] + 0.11 * data.data[i * 4 + 2];
    const dots = dither(levels(gray), w, h);
    for (let i = 0; i < dots.length; i++) {
      data.data[i * 4] = 23;
      data.data[i * 4 + 1] = 16;
      data.data[i * 4 + 2] = 31;
      data.data[i * 4 + 3] = dots[i] ? 255 : 0;
    }
    pen.putImageData(data, 0, 0);
    return { url: canvas.toDataURL("image/png"), w, h };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(src);
  }
}
