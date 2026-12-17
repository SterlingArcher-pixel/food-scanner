/*
 * A small brake on passcode guessing. It lives in the server's memory, so it resets when the server restarts
 * and isn't shared between copies of it. It slows a guesser down; the passcode's length is what stops one.
 */
export function createAttemptLimiter(opts: { max: number; windowMs: number }) {
  const failures = new Map<string, number[]>();
  const recent = (key: string, now: number) => (failures.get(key) || []).filter((t) => now - t < opts.windowMs);
  return {
    /** True when this address has used up its wrong guesses for now. */
    blocked(key: string, now: number = Date.now()): boolean {
      return recent(key, now).length >= opts.max;
    },
    /** Record a wrong guess. */
    fail(key: string, now: number = Date.now()): void {
      if (failures.size > 5000) failures.clear();
      failures.set(key, [...recent(key, now), now]);
    },
  };
}

/** Five wrong passcodes from one address, then a ten-minute wait. Shared by the two routes that spend the Claude key. */
export const passcodeAttempts = createAttemptLimiter({ max: 5, windowMs: 10 * 60 * 1000 });

/** The caller's address as the hosting platform reports it. */
export function clientKey(request: Request): string {
  return (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
}
