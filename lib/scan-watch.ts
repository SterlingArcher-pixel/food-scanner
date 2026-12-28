/**
 * Counts camera frames in a row that couldn't be read at all. A frame with no barcode in it is fine and isn't
 * counted; this is for the reader itself failing. After `limit` in a row, the camera view should say so.
 */
export function createFailureCounter(limit: number): { ok(): void; fail(): boolean } {
  let run = 0;
  return {
    ok() {
      run = 0;
    },
    fail() {
      run += 1;
      return run >= limit;
    },
  };
}

/**
 * How long the camera looks before it says no barcode has turned up. Long enough to line a package up,
 * short enough that nobody holds the phone over a plate for a minute waiting for something to happen.
 */
export const NO_BARCODE_HINT_MS = 8000;

export type CameraProblem = "refused" | "unavailable" | "reader";

const PROBLEM: Record<CameraProblem, string> = {
  refused: "Camera access was refused.",
  unavailable: "The camera isn't available here.",
  reader: "The barcode reader isn't working on this phone.",
};

/**
 * The one line above the camera picture. The barcode camera reads barcodes and nothing else, so the line says so,
 * and names the way forward for a plate, a menu or a label. `photo` is whether a photo can be taken instead.
 */
export function cameraLine(state: { problem?: CameraProblem; waited: boolean; photo: boolean }): string {
  if (state.problem) return PROBLEM[state.problem] + (state.photo ? " Take a photo instead, or type the number." : " Type the number instead.");
  if (state.waited) {
    return state.photo
      ? "No barcode found yet. If this is a plate of food, a menu or a label, take a photo instead."
      : "No barcode found yet. If there isn't one, close the camera and type it in.";
  }
  return state.photo ? "Hold a barcode inside the frame. For a plate of food, a menu or a label, take a photo instead." : "Hold the barcode inside the frame.";
}
