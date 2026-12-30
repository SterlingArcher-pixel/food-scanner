/* The small extras: movement and vibration. Nothing on the page depends on either. */

/** False with reduced motion on. */
export const wantsMotion = (): boolean => !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** A short buzz on phones that let a web page ask for one. iPhones don't. */
export function buzz(pattern: number | number[] = 12): void {
  try {
    if (typeof navigator.vibrate === "function" && wantsMotion()) navigator.vibrate(pattern);
  } catch {
    // nothing depends on it
  }
}
