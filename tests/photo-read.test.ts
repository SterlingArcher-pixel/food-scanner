import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { CLAUDE_LIMIT_MS } from "@/lib/claude";
import { elapsedLabel, PHOTO_LIMIT_MS, postJson, runBounded, STILL_WAITING_MS, waitLine } from "@/lib/photo-read";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

const never = <T>() => new Promise<T>(() => {});
const noCancel = () => new AbortController().signal;

test("a read that finishes hands back what the server said, and leaves nothing running", async () => {
  const out = await runBounded({ prepare: async () => "img", send: async (img) => img + ":read", cancel: noCancel() });
  expect(out).toEqual({ status: "done", value: "img:read" });
  expect(vi.getTimerCount()).toBe(0);
});

test("a read that never answers is stopped at the time limit, and the request is told to stop", async () => {
  let signal: AbortSignal | undefined;
  const run = runBounded({
    prepare: async () => "img",
    send: (_img, s) => {
      signal = s;
      return never<string>();
    },
    cancel: noCancel(),
  });
  await vi.advanceTimersByTimeAsync(PHOTO_LIMIT_MS - 1);
  expect(signal?.aborted).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(await run).toEqual({ status: "stopped", why: "timeout" });
  expect(signal?.aborted).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});

test("a photo that never finishes opening is stopped at the same limit", async () => {
  const send = vi.fn(async () => "x");
  const run = runBounded({ prepare: () => never<string>(), send, cancel: noCancel() });
  await vi.advanceTimersByTimeAsync(PHOTO_LIMIT_MS);
  expect(await run).toEqual({ status: "stopped", why: "timeout" });
  expect(send).not.toHaveBeenCalled();
});

test("Cancel stops the read at once, and the request is told to stop", async () => {
  const cancel = new AbortController();
  let signal: AbortSignal | undefined;
  const run = runBounded({
    prepare: async () => "img",
    send: (_img, s) => {
      signal = s;
      return never<string>();
    },
    cancel: cancel.signal,
  });
  await vi.advanceTimersByTimeAsync(3000);
  cancel.abort();
  expect(await run).toEqual({ status: "stopped", why: "cancelled" });
  expect(signal?.aborted).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});

test("a read cancelled before it starts sends nothing", async () => {
  const cancel = new AbortController();
  cancel.abort();
  const prepare = vi.fn(async () => "img");
  expect(await runBounded({ prepare, send: async () => "x", cancel: cancel.signal })).toEqual({ status: "stopped", why: "cancelled" });
  expect(prepare).not.toHaveBeenCalled();
});

test("a photo that can't be opened and a request that can't be sent are told apart", async () => {
  const unopened = await runBounded({
    prepare: async () => {
      throw new Error("decode");
    },
    send: async () => "x",
    cancel: noCancel(),
  });
  expect(unopened).toEqual({ status: "failed", why: "unopened" });
  const offline = await runBounded({
    prepare: async () => "img",
    send: async () => {
      throw new TypeError("Failed to fetch");
    },
    cancel: noCancel(),
  });
  expect(offline).toEqual({ status: "failed", why: "network" });
});

test("a request that fails because it was stopped is reported as stopped, not as a network fault", async () => {
  const cancel = new AbortController();
  const run = runBounded({
    prepare: async () => "img",
    // What fetch does when its signal fires: it rejects.
    send: (_img, s) => new Promise<string>((_, reject) => s.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")))),
    cancel: cancel.signal,
  });
  await vi.advanceTimersByTimeAsync(10);
  cancel.abort();
  expect(await run).toEqual({ status: "stopped", why: "cancelled" });
});

test("the phone waits longer than the server does, so the server's own answer about a slow read arrives first", () => {
  expect(PHOTO_LIMIT_MS).toBeGreaterThanOrEqual(CLAUDE_LIMIT_MS + 10_000);
  expect(PHOTO_LIMIT_MS).toBeLessThanOrEqual(90_000);
});

test("the waiting line names what is running, and changes once it has run a while", () => {
  expect(waitLine("photo", 0)).toBe("Reading your photo.");
  expect(waitLine("photo", STILL_WAITING_MS - 1)).toBe("Reading your photo.");
  expect(waitLine("photo", STILL_WAITING_MS)).toBe("Still reading your photo. This can take up to a minute.");
  expect(waitLine("menu", 0)).toBe("Asking Claude about each dish.");
  expect(waitLine("menu", STILL_WAITING_MS)).toBe("Still asking Claude. This can take up to a minute.");
});

test("the time shown counts whole seconds", () => {
  expect(elapsedLabel(0)).toBe("0 seconds");
  expect(elapsedLabel(1400)).toBe("1 second");
  expect(elapsedLabel(12_900)).toBe("12 seconds");
});

test("the request carries the passcode in a header and the body as JSON, and passes the stop signal on", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const fake = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify({ kind: "none" }), { status: 200 });
  }) as unknown as typeof fetch;
  const signal = new AbortController().signal;
  expect(await postJson("/api/read", { base64: "AAAA" }, "a-passcode-for-tests", signal, fake)).toEqual({ ok: true, json: { kind: "none" } });
  expect(calls[0].url).toBe("/api/read");
  expect(calls[0].init.method).toBe("POST");
  expect(calls[0].init.signal).toBe(signal);
  expect(calls[0].init.body).toBe('{"base64":"AAAA"}');
  expect((calls[0].init.headers as Record<string, string>)["x-scan-passcode"]).toBe("a-passcode-for-tests");
  // The passcode is never put in the address or the body.
  expect(calls[0].url + String(calls[0].init.body)).not.toContain("a-passcode-for-tests");
});

test("a refused request hands back the status and the server's reason, and a reply that isn't JSON counts as a failure", async () => {
  const refused = (async () => new Response(JSON.stringify({ error: "claude_timeout" }), { status: 502 })) as unknown as typeof fetch;
  expect(await postJson("/api/read", {}, "code", noCancel(), refused)).toEqual({ ok: false, status: 502, error: "claude_timeout" });
  const html = (async () => new Response("<html>Gateway timeout</html>", { status: 504 })) as unknown as typeof fetch;
  expect(await postJson("/api/read", {}, "code", noCancel(), html)).toEqual({ ok: false, status: 504, error: "" });
  const empty = (async () => new Response("not json", { status: 200 })) as unknown as typeof fetch;
  expect(await postJson("/api/read", {}, "code", noCancel(), empty)).toEqual({ ok: false, status: 200, error: "" });
});
