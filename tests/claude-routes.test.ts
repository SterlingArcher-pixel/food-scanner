import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST as infer } from "@/app/api/infer/route";
import { POST as read } from "@/app/api/read/route";

// These tests are about the site with its passcode on. tests/no-passcode.test.ts covers it switched off.
vi.mock("@/lib/limits", async (load) => ({ ...(await load<typeof import("@/lib/limits")>()), PASSCODE_ON: true }));

// Made up for these tests. No real key or passcode is used anywhere in this file.
const PASS = "a-passcode-for-tests-only";
const KEY = "not-a-real-key";

const photo = (passcode = PASS) =>
  new Request("http://localhost/api/read", {
    method: "POST",
    headers: { "content-type": "application/json", "x-scan-passcode": passcode },
    body: JSON.stringify({ mediaType: "image/jpeg", base64: "AAAA" }),
  });
const menu = () =>
  new Request("http://localhost/api/infer", {
    method: "POST",
    headers: { "content-type": "application/json", "x-scan-passcode": PASS },
    body: JSON.stringify({ dishes: [{ name: "Caesar salad", text: "romaine, croutons", section: "Salads" }] }),
  });
const claudeSays = (body: unknown, status = 200) => {
  const fake = vi.fn(async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status }));
  vi.stubGlobal("fetch", fake);
  return fake;
};
const answer = (value: unknown, extra: Record<string, unknown> = {}) => ({ content: [{ type: "text", text: JSON.stringify(value) }], stop_reason: "end_turn", ...extra });
const lines = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.map((c) => c.join(" "));

let log: ReturnType<typeof vi.spyOn>;
let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", KEY);
  vi.stubEnv("SCAN_PASSCODE", PASS);
  log = vi.spyOn(console, "log").mockImplementation(() => {});
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("a plate that was read comes back as a meal, and the server writes one line about how the read went", async () => {
  claudeSays(answer({ kind: "meal", name: "Eggs Benedict", sure: true, seen: [], likely: [] }, { usage: { input_tokens: 3900, output_tokens: 120 } }));
  const res = await read(photo());
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ kind: "meal", name: "Eggs Benedict", sure: true });
  expect(lines(log)).toHaveLength(1);
  expect(lines(log)[0]).toMatch(/^\[read\] ok kind=meal ms=\d+ chars=4 stop=end_turn in=3900 out=120 thought=no$/);
  expect(lines(warn)).toHaveLength(0);
});

test("nothing from the photo, the answer, the key or the passcode reaches the log", async () => {
  claudeSays(answer({ kind: "product", brand: "Acme", name: "Honey Granola", ingredients: "oats, honey", notes: "" }));
  await read(photo());
  claudeSays({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }, 401);
  await read(photo());
  const all = [...lines(log), ...lines(warn)].join("\n");
  expect(all.split("\n")).toHaveLength(2);
  for (const secret of ["Acme", "Granola", "oats", "AAAA", KEY, PASS, "x-api-key", "authentication_error"]) expect(all, secret).not.toContain(secret);
});

test("a key Claude refuses is reported as the site's photo reading not working, with the status in the log", async () => {
  claudeSays({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }, 401);
  const res = await read(photo());
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: "reader_setup" });
  expect(lines(warn)[0]).toMatch(/^\[read\] failed reason=reader_setup detail=status_401 why=bad_key ms=\d+ chars=4$/);
});

test("an overloaded Claude is reported as busy, and a reply with no answer in it as unusable", async () => {
  claudeSays({ type: "error", error: { type: "overloaded_error", message: "Overloaded" } }, 529);
  const busy = await read(photo());
  expect(busy.status).toBe(502);
  expect(await busy.json()).toEqual({ error: "reader_busy" });

  // Plain words where the JSON should be.
  claudeSays({ content: [{ type: "text", text: "I can't make out this photo." }], stop_reason: "end_turn" });
  const unusable = await read(photo());
  expect(unusable.status).toBe(502);
  expect(await unusable.json()).toEqual({ error: "reader_reply" });
  expect(lines(warn)[1]).toMatch(/^\[read\] failed reason=reader_reply detail=no_json ms=\d+ chars=4 stop=end_turn in=0 out=0 thought=no$/);
});

test("an answer that ran out of room is logged with the model's own counts", async () => {
  claudeSays({
    content: [{ type: "thinking", thinking: "" }, { type: "text", text: '{"kind":"menu","items":[{"name":"Sou' }],
    stop_reason: "max_tokens",
    usage: { input_tokens: 3900, output_tokens: 4000 },
  });
  const res = await read(photo());
  expect(await res.json()).toEqual({ error: "reader_reply" });
  expect(lines(warn)[0]).toMatch(/^\[read\] failed reason=reader_reply detail=cut_off ms=\d+ chars=4 stop=max_tokens in=3900 out=4000 thought=yes$/);
});

test("a wrong passcode is refused before Claude is asked, and nothing is logged", async () => {
  const fake = claudeSays(answer({ kind: "none" }));
  const res = await read(photo("not-the-passcode-at-all"));
  expect(res.status).toBe(401);
  expect(fake).not.toHaveBeenCalled();
  expect([...lines(log), ...lines(warn)]).toHaveLength(0);
});

test("the menu question reports its failures the same way, and logs one line with no dish in it", async () => {
  claudeSays(answer({ items: [{ line: 1, likely: [{ concept: "raw_egg", why: "Caesar dressing is often made with raw egg." }] }] }, { usage: { input_tokens: 900, output_tokens: 80 } }));
  const ok = await infer(menu());
  expect(ok.status).toBe(200);
  expect(await ok.json()).toMatchObject({ checked: 1, items: [{ line: 1 }] });
  expect(lines(log)[0]).toMatch(/^\[infer\] ok kind=infer ms=\d+ stop=end_turn in=900 out=80 thought=no$/);

  claudeSays({ type: "error" }, 429);
  const busy = await infer(menu());
  expect(busy.status).toBe(502);
  expect(await busy.json()).toEqual({ error: "reader_busy" });
  expect(lines(warn)[0]).toMatch(/^\[infer\] failed reason=reader_busy detail=status_429 why=other ms=\d+$/);
  expect([...lines(log), ...lines(warn)].join("\n")).not.toMatch(/Caesar|romaine|Salads/);
});
