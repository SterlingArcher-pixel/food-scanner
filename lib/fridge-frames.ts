import { FRAMES, framePath } from "@/lib/fridge";

/* The in-between pictures are only for the moving doors, so they wait until the page is idle and are never needed for anything to work. */

let ready: HTMLImageElement[] | null = null;
let loading: Promise<void> | null = null;

/** False with reduced motion or data saving on. Then the doors don't swing and the in-between pictures aren't loaded. */
export function wantsMotion(): boolean {
  const data = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return !data?.saveData && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function loadFrames(): Promise<void> {
  loading ??= Promise.all(
    Array.from({ length: FRAMES }, async (_, i) => {
      const img = new Image();
      img.src = framePath(i);
      await img.decode();
      return img;
    }),
  ).then(
    (all) => {
      ready = all;
    },
    () => {
      // One didn't load. The doors open without swinging, and the next visit to a fridge tries again.
      loading = null;
    },
  );
  return loading;
}

/** Every picture, or null while any is missing. */
export const framesReady = (): HTMLImageElement[] | null => ready;

/** Runs when the page has nothing better to do, and not at all if it is left first. */
export function whenIdle(run: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(run, { timeout: 4000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = setTimeout(run, 1200);
  return () => clearTimeout(id);
}

/** A short buzz on phones that offer one to web pages. iPhones don't. It is an extra, so a refusal is ignored. */
export function buzz(pattern: number | number[] = 12): void {
  try {
    if (typeof navigator.vibrate === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) navigator.vibrate(pattern);
  } catch {
    // nothing depends on it
  }
}
