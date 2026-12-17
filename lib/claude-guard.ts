import { tooLarge } from "./image";
import { passcodeOk } from "./passcode";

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
  if (!passcodeOk(opts.given, opts.passcode)) return { status: 401, error: "passcode" };
  if (opts.base64 !== undefined && tooLarge(opts.base64)) return { status: 413, error: "too_large" };
  return null;
}
