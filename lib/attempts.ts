import { READS_PER_DAY, READS_PER_HOUR, RECIPES_PER_DAY, RECIPES_PER_HOUR } from "./limits";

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

/**
 * How many Claude calls the site makes while its passcode is off: a share for each connection by the hour, and one for
 * everyone by the day. Like the brake above it lives in the server's memory, so it slows a script down and isn't a cap.
 */
export function createReadLimit(opts: { perHour: number; perDay: number }) {
  const hour = createAttemptLimiter({ max: opts.perHour, windowMs: 3_600_000 });
  const day = createAttemptLimiter({ max: opts.perDay, windowMs: 24 * 3_600_000 });
  return {
    /** True, and counted, when this connection may make another call now. A refusal isn't counted. */
    take(key: string, now: number = Date.now()): boolean {
      if (hour.blocked(key, now) || day.blocked("everyone", now)) return false;
      hour.fail(key, now);
      day.fail("everyone", now);
      return true;
    },
  };
}

/** Shared by the two routes that spend the Claude key. Used only while the passcode is off. */
export const claudeReads = createReadLimit({ perHour: READS_PER_HOUR, perDay: READS_PER_DAY });

/** Recipe links opened, whether or not they held a recipe. They cost nothing, so this only stops the site being used to hammer another one. */
export const recipeOpens = createReadLimit({ perHour: RECIPES_PER_HOUR, perDay: RECIPES_PER_DAY });

/** The caller's address as the hosting platform reports it. */
export function clientKey(request: Request): string {
  return (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
}
