import { tooLarge } from "./image";
import { MIN_PASSCODE_LENGTH, passcodeOk } from "./passcode";

/**
 * Gate for the routes that spend the Claude API key. Order matters: configuration, then passcode, then size.
 * Returns null when the request may go ahead.
 */
export function claudeGuard(opts: {
  apiKey: string | undefined;
  passcode: string | undefined;
  given: string | null;
  base64?: string;
}): { status: number; error: string } | null {
  if (!opts.apiKey || !opts.passcode) return { status: 503, error: "not_configured" };
  if (opts.passcode.length < MIN_PASSCODE_LENGTH) return { status: 503, error: "weak_passcode" };
  if (!passcodeOk(opts.given, opts.passcode)) return { status: 401, error: "passcode" };
  if (opts.base64 !== undefined && tooLarge(opts.base64)) return { status: 413, error: "too_large" };
  return null;
}

/** Whether photo reading is switched on, and why not when it isn't. Says nothing about the values themselves. */
export function photoStatus(apiKey: string | undefined, passcode: string | undefined): { photo: boolean; reason?: string } {
  const guard = claudeGuard({ apiKey, passcode, given: passcode ?? null });
  return guard ? { photo: false, reason: guard.error } : { photo: true };
}
