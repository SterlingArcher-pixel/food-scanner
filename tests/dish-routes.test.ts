import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("next/cache", () => ({ cacheLife: () => {} }));

const from = (path: string, body: unknown, ip = "10.1.0.1") =>
  new Request("http://localhost/api/" + path, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip }, body: JSON.stringify(body) });
const answers = (value: unknown, status = 200) => {
  const fake = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(value), { status }));
  vi.stubGlobal("fetch", fake);
  return fake;
};

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("ANTHROPIC_API_KEY", "not-a-real-key");
  vi.stubEnv("SCAN_PASSCODE", "");
  for (const m of ["log", "warn", "error"] as const) vi.spyOn(console, m).mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("one dish asked about on its own comes back with what it's made with, and only that dish is sent", async () => {
  const fake = answers({
    content: [{ type: "text", text: JSON.stringify({ usual: [{ food: "egg", often: "usually", when: "after", concept: "raw_egg", why: "Egg is stirred in off the heat." }, { food: "rice", often: "usually", when: "cooked", concept: "" }] }) }],
    stop_reason: "end_turn",
  });
  const { POST } = await import("@/app/api/infer/route");
  const res = await POST(from("infer", { dishes: [{ name: "Avgolemono", text: "chicken" }], detail: true }));
  expect(await res.json()).toEqual({
    items: [{ line: 1, likely: [{ concept: "raw_egg", why: "Egg is stirred in off the heat." }], usual: [{ name: "egg", often: "usually", late: true, by: "claude", concept: "raw_egg" }, { name: "rice", often: "usually", late: false, by: "claude" }] }],
    checked: 1,
  });
  const sent = String(fake.mock.calls[0][1]?.body);
  expect(sent).toContain("Avgolemono - chicken");
  expect(sent).toContain("commonly made with");
});

test("asking for detail on a whole menu looks at the first dish only", async () => {
  const fake = answers({ content: [{ type: "text", text: '{"usual":[]}' }], stop_reason: "end_turn" });
  const { POST } = await import("@/app/api/infer/route");
  const res = await POST(from("infer", { dishes: [{ name: "Pho" }, { name: "Ramen" }], detail: true }));
  expect(await res.json()).toEqual({ items: [], checked: 1 });
  expect(String(fake.mock.calls[0][1]?.body)).not.toContain("Ramen");
});
