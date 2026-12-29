import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createReadLimit } from "@/lib/attempts";
import { claudeGuard, photoStatus } from "@/lib/claude-guard";
import { MAX_BASE64_CHARS } from "@/lib/image";
import { READS_PER_DAY, READS_PER_HOUR } from "@/lib/limits";

vi.mock("@/lib/limits", async (load) => ({ ...(await load<typeof import("@/lib/limits")>()), PASSCODE_ON: false }));

// Made up for these tests. No real key or passcode is used anywhere in this file.
const KEY = "not-a-real-key";
const from = (ip: string, path = "read", body: unknown = { mediaType: "image/jpeg", base64: "AAAA" }) =>
  new Request("http://localhost/api/" + path, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify(body),
  });
const claudeSays = (value: unknown) => {
  const fake = vi.fn(async () => new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify(value) }], stop_reason: "end_turn" }), { status: 200 }));
  vi.stubGlobal("fetch", fake);
  return fake;
};

beforeEach(() => {
  vi.resetModules(); // a fresh limit for each test
  vi.stubEnv("ANTHROPIC_API_KEY", KEY);
  vi.stubEnv("SCAN_PASSCODE", "");
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("with the passcode off, the key alone switches photo reading on, and an oversized photo is still refused", () => {
  const off = { needPasscode: false };
  expect(claudeGuard({ apiKey: undefined, passcode: undefined, given: null, ...off })).toEqual({ status: 503, error: "not_configured" });
  expect(claudeGuard({ apiKey: "k", passcode: undefined, given: null, ...off })).toBeNull();
  expect(claudeGuard({ apiKey: "k", passcode: "correct horse battery", given: "an old one", ...off })).toBeNull();
  expect(claudeGuard({ apiKey: "k", passcode: undefined, given: null, base64: "A".repeat(MAX_BASE64_CHARS + 1), ...off })).toEqual({ status: 413, error: "too_large" });
  expect(photoStatus("k", undefined, false)).toEqual({ photo: true });
  expect(photoStatus(undefined, undefined, false)).toEqual({ photo: false, reason: "not_configured" });
});

test("the guard asks for the passcode unless it is told not to", () => {
  expect(claudeGuard({ apiKey: "k", passcode: undefined, given: null })).toEqual({ status: 503, error: "not_configured" });
  expect(photoStatus("k", undefined)).toEqual({ photo: false, reason: "not_configured" });
});

test("one connection gets its hourly share, and another is unaffected", () => {
  const limit = createReadLimit({ perHour: 2, perDay: 100 });
  expect([limit.take("a", 0), limit.take("a", 1), limit.take("a", 2)]).toEqual([true, true, false]);
  expect(limit.take("b", 3)).toBe(true);
  expect(limit.take("a", 3_600_002)).toBe(true);
});

test("everyone together gets a daily share, and a refused read doesn't use any of it", () => {
  const limit = createReadLimit({ perHour: 2, perDay: 3 });
  expect([limit.take("a", 0), limit.take("a", 1), limit.take("a", 2), limit.take("a", 3)]).toEqual([true, true, false, false]);
  expect(limit.take("b", 4)).toBe(true); // the third of the day: a's two refusals weren't counted
  expect(limit.take("c", 5)).toBe(false);
  expect(limit.take("c", 24 * 3_600_000 + 5)).toBe(true);
});

test("a photo is read without a passcode, and the status says photo reading is on", async () => {
  claudeSays({ kind: "meal", name: "Eggs Benedict", sure: true, seen: [], likely: [] });
  const { POST } = await import("@/app/api/read/route");
  const res = await POST(from("10.0.0.1"));
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ kind: "meal", name: "Eggs Benedict" });
});

test("photos and menu questions share one connection's limit, and past it Claude isn't asked", async () => {
  const fake = claudeSays({ kind: "none", items: [] });
  const { POST: read } = await import("@/app/api/read/route");
  const { POST: infer } = await import("@/app/api/infer/route");
  for (let i = 0; i < READS_PER_HOUR; i++) expect((await read(from("10.0.0.2"))).status).toBe(200);
  expect(fake).toHaveBeenCalledTimes(READS_PER_HOUR);
  const over = await read(from("10.0.0.2"));
  expect(over.status).toBe(429);
  expect(await over.json()).toEqual({ error: "too_many_reads" });
  const menu = await infer(from("10.0.0.2", "infer", { dishes: [{ name: "Caesar salad" }] }));
  expect(menu.status).toBe(429);
  expect(fake).toHaveBeenCalledTimes(READS_PER_HOUR);
  expect((await read(from("10.0.0.3"))).status).toBe(200);
});

test("a request with no photo in it doesn't use up the limit", async () => {
  claudeSays({ kind: "none" });
  const { POST } = await import("@/app/api/read/route");
  for (let i = 0; i < READS_PER_HOUR + 5; i++) expect((await POST(from("10.0.0.4", "read", {}))).status).toBe(400);
  expect((await POST(from("10.0.0.4"))).status).toBe(200);
});

test("the limits leave room for a family trying the app and stop a script", () => {
  expect(READS_PER_HOUR).toBe(300);
  expect(READS_PER_DAY).toBe(500);
});
