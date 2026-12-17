import { createHash, timingSafeEqual } from "node:crypto";

/** True only when a passcode is configured and the given one matches it. Compared in constant time. */
export function passcodeOk(given: string | null, expected: string | undefined): boolean {
  if (!expected || !given) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
