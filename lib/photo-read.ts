/*
 * A photo read, or a question to Claude about a menu, as the phone runs it: one time limit, a way to stop it,
 * and a line that says what is happening. Kept out of the screen so it can be tested.
 */

import type { AskKind } from "@/lib/messages";

/**
 * How long the phone waits for the whole thing: opening the photo, sending it, and the answer. The server gives up
 * on Claude sooner (CLAUDE_LIMIT_MS in lib/claude.ts), so its own answer about a slow read normally arrives first.
 */
export const PHOTO_LIMIT_MS = 75_000;

/** After this long, the waiting line says the read is still going. */
export const STILL_WAITING_MS = 20_000;

/** The line shown, and read out, while a request runs. It changes once, so a screen reader isn't told every second. */
export function waitLine(kind: AskKind, elapsedMs: number): string {
  const long = elapsedMs >= STILL_WAITING_MS;
  if (kind === "menu") return long ? "Still asking Claude. This can take up to a minute." : "Asking Claude about each dish.";
  if (kind === "second") return long ? "Still reading both photos. This can take up to a minute." : "Reading both photos.";
  return long ? "Still reading your photo. This can take up to a minute." : "Reading your photo.";
}

/** The running time next to the Cancel button. */
export function elapsedLabel(elapsedMs: number): string {
  const s = Math.max(0, Math.floor(elapsedMs / 1000));
  return s === 1 ? "1 second" : `${s} seconds`;
}

export type StopReason = "cancelled" | "timeout";
export type FailReason = "unopened" | "network";

export type BoundedOutcome<T> = { status: "done"; value: T } | { status: "stopped"; why: StopReason } | { status: "failed"; why: FailReason };

/**
 * Run the two steps of a request under one time limit: `prepare` (open and shrink the photo) and `send`.
 * Never throws. It ends when the work finishes, when the limit passes, or when `cancel` fires, whichever is first,
 * and `send` gets a signal that fires in the last two cases so the request itself is dropped.
 */
export async function runBounded<I, T>(opts: {
  prepare: () => Promise<I>;
  send: (prepared: I, signal: AbortSignal) => Promise<T>;
  /** Fires when the person taps Cancel. */
  cancel: AbortSignal;
  limitMs?: number;
}): Promise<BoundedOutcome<T>> {
  if (opts.cancel.aborted) return { status: "stopped", why: "cancelled" };

  const stop = new AbortController();
  const state: { why: StopReason | null } = { why: null };
  const halt = (why: StopReason) => {
    if (state.why) return;
    state.why = why;
    stop.abort();
  };
  const onCancel = () => halt("cancelled");
  opts.cancel.addEventListener("abort", onCancel, { once: true });
  const timer = setTimeout(() => halt("timeout"), opts.limitMs ?? PHOTO_LIMIT_MS);

  // Loses every race until the read is stopped, then wins it. This is what ends a step that can't be interrupted.
  const stopped = new Promise<never>((_, reject) => {
    stop.signal.addEventListener("abort", () => reject(new Error("stopped")), { once: true });
  });
  stopped.catch(() => {});

  try {
    let prepared: I;
    try {
      prepared = await Promise.race([opts.prepare(), stopped]);
    } catch {
      return state.why ? { status: "stopped", why: state.why } : { status: "failed", why: "unopened" };
    }
    try {
      return { status: "done", value: await Promise.race([opts.send(prepared, stop.signal), stopped]) };
    } catch {
      return state.why ? { status: "stopped", why: state.why } : { status: "failed", why: "network" };
    }
  } finally {
    clearTimeout(timer);
    opts.cancel.removeEventListener("abort", onCancel);
  }
}

export type PostReply = { ok: true; json: unknown } | { ok: false; status: number; error: string };

/**
 * One POST to a Claude route. The passcode travels in a header, never in the address or the body.
 * Resolves with the server's answer or its refusal; throws only when the request couldn't be made or was stopped.
 */
export async function postJson(path: string, body: unknown, passcode: string, signal: AbortSignal, fetchImpl?: typeof fetch): Promise<PostReply> {
  const r = await (fetchImpl ?? fetch)(path, {
    method: "POST",
    headers: { "content-type": "application/json", "x-scan-passcode": passcode },
    body: JSON.stringify(body),
    signal,
  });
  const j: unknown = await r.json().catch(() => null);
  if (!r.ok || !j) {
    const error = j && typeof j === "object" ? (j as { error?: unknown }).error : "";
    return { ok: false, status: r.status, error: typeof error === "string" ? error : "" };
  }
  return { ok: true, json: j };
}
