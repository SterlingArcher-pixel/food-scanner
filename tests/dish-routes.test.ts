import { afterEach, beforeEach, expect, test, vi } from "vitest";

vi.mock("next/cache", () => ({ cacheLife: () => {} }));

const from = (path: string, body: unknown, ip = "10.1.0.1") =>
  new Request("http://localhost/api/" + path, { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip }, body: JSON.stringify(body) });
const answers = (value: unknown, status = 200) => {
  const fake = vi.fn<typeof fetch>(async () => new Response(JSON.stringify(value), { status }));
  vi.stubGlobal("fetch", fake);
  return fake;
};
const soup = { foods: [{ fdcId: 1, description: "Soup, tomato", finalFoodInputFoods: [{ foodDescription: "Salt, table", rank: 1 }] }] };

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("ANTHROPIC_API_KEY", "not-a-real-key");
  vi.stubEnv("SCAN_PASSCODE", "");
  vi.stubEnv("FDC_API_KEY", "not-a-real-usda-key");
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

test("a recipe is USDA's, and the dish name is in no log line", async () => {
  answers(soup);
  const { POST } = await import("@/app/api/recipe/route");
  const found = await (await POST(from("recipe", { name: "Tomato soup" }))).json();
  expect(found).toMatchObject({ status: "found", recipe: { dish: "Soup, tomato", foods: [{ name: "salt", often: "usually" }] } });
  expect(await (await POST(from("recipe", { name: "Avgolemono with rice" }))).json()).toEqual({ status: "none" });
  answers({}, 503);
  expect(await (await POST(from("recipe", { name: "Lentil soup" }))).json()).toEqual({ status: "error" });
  const logged = JSON.stringify([...vi.mocked(console.error).mock.calls, ...vi.mocked(console.log).mock.calls]);
  expect(logged).toContain("USDA failed");
  expect(logged).not.toMatch(/lentil/i);
});

test("with no USDA key the server says it didn't ask, and a bad request or too many are refused", async () => {
  const fake = answers(soup);
  const { POST } = await import("@/app/api/recipe/route");
  for (const body of [{}, { name: "  " }, { name: 4 }]) expect((await POST(from("recipe", body))).status).toBe(400);
  vi.stubEnv("FDC_API_KEY", "");
  expect(await (await POST(from("recipe", { name: "Tomato soup" }))).json()).toEqual({ status: "not_asked" });
  expect(fake).not.toHaveBeenCalled();
  vi.stubEnv("FDC_API_KEY", "not-a-real-usda-key");
  let last = 200;
  for (let i = 0; i < 61; i++) last = (await POST(from("recipe", { name: "Tomato soup" }, "10.1.0.9"))).status;
  expect(last).toBe(429);
});
