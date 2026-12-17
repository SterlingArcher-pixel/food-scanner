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
