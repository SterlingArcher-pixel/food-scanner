import { createHash, timingSafeEqual } from "node:crypto";

/** A shorter passcode could be guessed, and each guess that lands spends the Claude key. */
export const MIN_PASSCODE_LENGTH = 12;

/** True only when a passcode is configured and the given one matches it. Compared in constant time. */
export function passcodeOk(given: string | null, expected: string | undefined): boolean {
  if (!expected || !given) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}
