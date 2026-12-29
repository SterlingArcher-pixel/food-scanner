import { expect, test } from "vitest";
import { askClaude, extractJson, fitDishes, inferPrompt, normalizeInfer, normalizeScan, scanPrompt } from "@/lib/claude";
import { createAttemptLimiter } from "@/lib/attempts";
import { claudeGuard, photoStatus } from "@/lib/claude-guard";
import { fitWithin, MAX_BASE64_CHARS, tooLarge } from "@/lib/image";
import { MIN_PASSCODE_LENGTH, passcodeOk } from "@/lib/passcode";

test("extractJson finds the value in a bare, fenced or wrapped reply", () => {
  expect(extractJson('{"a":1}')).toEqual({ a: 1 });
  expect(extractJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  expect(extractJson('Here it is: {"a":1} Thanks.')).toEqual({ a: 1 });
  expect(extractJson("no json here")).toBeNull();
});

test("passcodeOk needs a configured passcode and an exact match", () => {
  expect(passcodeOk("abc", "abc")).toBe(true);
  expect(passcodeOk("abd", "abc")).toBe(false);
  expect(passcodeOk(null, "abc")).toBe(false);
  expect(passcodeOk("abc", undefined)).toBe(false);
  expect(passcodeOk("", "")).toBe(false);
});

test("fitWithin downsizes only when the long side is over the limit", () => {
  expect(fitWithin(4032, 3024, 1600)).toEqual({ w: 1600, h: 1200 });
  expect(fitWithin(800, 600, 1600)).toEqual({ w: 800, h: 600 });
  expect(fitWithin(3024, 4032, 1600)).toEqual({ w: 1200, h: 1600 });
});

test("tooLarge refuses a photo the server's request limit couldn't carry", () => {
  expect(tooLarge("A".repeat(1000))).toBe(false);
  expect(tooLarge("A".repeat(MAX_BASE64_CHARS + 1))).toBe(true);
});

const ids = ["raw_egg", "grapefruit"];

test("normalizeScan trims a product, keeps only known concepts on a menu, and turns garbage into none", () => {
  expect(normalizeScan({ kind: "product", name: " Doritos Cool Ranch ", brand: "Doritos", ingredients: "Corn", notes: "" }, ids)).toEqual({
    kind: "product",
    name: "Doritos Cool Ranch",
    brand: "Doritos",
    ingredients: "Corn",
    notes: "",
  });
  expect(
    normalizeScan(
      { kind: "menu", items: [{ name: "Caesar", text: "", likely: [{ concept: "raw_egg", why: "dressing" }, { concept: "made_up", why: "x" }] }] },
      ids,
    ),
  ).toEqual({ kind: "menu", items: [{ name: "Caesar", text: "", section: "", likely: [{ concept: "raw_egg", why: "dressing" }] }] , truncated: false });
  expect(normalizeScan("garbage", ids)).toEqual({ kind: "none" });
  expect(normalizeScan({ kind: "menu", items: [] }, ids)).toEqual({ kind: "none" });
});

test("normalizeScan caps a menu at 40 dishes and drops dishes with no name", () => {
  const items = Array.from({ length: 45 }, (_, i) => ({ name: i === 0 ? "" : "Dish " + i, text: "", likely: [] }));
  const r = normalizeScan({ kind: "menu", items }, ids);
  expect(r.kind === "menu" && r.items.length).toBe(40);
});

test("normalizeInfer keeps valid line numbers and known concepts only", () => {
  expect(
    normalizeInfer({ items: [{ line: 2, likely: [{ concept: "grapefruit", why: "juice" }] }, { line: 9, likely: [{ concept: "raw_egg", why: "x" }] }, { line: 1, likely: [{ concept: "nope", why: "x" }] }] }, ids, 3),
  ).toEqual({ items: [{ line: 2, likely: [{ concept: "grapefruit", why: "juice" }] }] });
  expect(normalizeInfer(null, ids, 3)).toEqual({ items: [] });
});

test("the prompts carry the concept list and the copy-only rule, and nothing about the user", () => {
  const concepts = [{ id: "raw_egg", ai: "raw or undercooked egg" }];
  const p = scanPrompt(concepts);
  expect(p).toContain("raw_egg");
  expect(p).toContain("Copy only what is printed");
  expect(p).toContain('"brand"');
  const q = inferPrompt(concepts, [{ name: "Caesar Salad", text: "romaine" }, { name: "Paloma", text: "" }]);
  expect(q).toContain("1. Caesar Salad - romaine");
  expect(q).toContain("2. Paloma");
  expect(q).toContain("raw_egg");
});

test("askClaude posts the image before the text, with the key and version headers", async () => {
  const calls: [string, { headers: Record<string, string>; body: string }][] = [];
  const fake = (async (url: string, init: { headers: Record<string, string>; body: string }) => {
    calls.push([url, init]);
    return new Response(JSON.stringify({ content: [{ type: "text", text: '{"kind":"none"}' }] }), { status: 200 });
  }) as unknown as typeof fetch;
  expect(await askClaude({ prompt: "p", images: [{ mediaType: "image/jpeg", base64: "AAAA" }], apiKey: "k", model: "m", fetchImpl: fake })).toEqual({ kind: "none" });
  expect(calls[0][0]).toBe("https://api.anthropic.com/v1/messages");
  expect(calls[0][1].headers["x-api-key"]).toBe("k");
  expect(calls[0][1].headers["anthropic-version"]).toBe("2026-10-21");
  const body = JSON.parse(calls[0][1].body);
  expect(body.model).toBe("m");
  expect(body.messages[0].content[0]).toEqual({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: "AAAA" } });
  expect(body.messages[0].content[1]).toEqual({ type: "text", text: "p" });
});

test("askClaude reads the text block even when a thinking block comes first", async () => {
  const fake = (async () =>
    new Response(JSON.stringify({ content: [{ type: "thinking", thinking: "hmm" }, { type: "text", text: '{"kind":"none"}' }] }), { status: 200 })) as unknown as typeof fetch;
  expect(await askClaude({ prompt: "p", apiKey: "k", model: "m", fetchImpl: fake })).toEqual({ kind: "none" });
});

test("askClaude fails loudly on an upstream error, a network error, or a reply with no JSON", async () => {
  const status500 = (async () => new Response("no", { status: 500 })) as unknown as typeof fetch;
  const offline = (async () => {
    throw new TypeError("fetch failed");
  }) as unknown as typeof fetch;
  const chatty = (async () => new Response(JSON.stringify({ content: [{ type: "text", text: "I can't read that." }] }), { status: 200 })) as unknown as typeof fetch;
  await expect(askClaude({ prompt: "p", apiKey: "k", model: "m", fetchImpl: status500 })).rejects.toThrow("claude");
  await expect(askClaude({ prompt: "p", apiKey: "k", model: "m", fetchImpl: offline })).rejects.toThrow("claude");
  await expect(askClaude({ prompt: "p", apiKey: "k", model: "m", fetchImpl: chatty })).rejects.toThrow("claude");
});

const PW = "correct horse battery";

test("claudeGuard checks configuration, then the passcode, then the size", () => {
  const big = "A".repeat(MAX_BASE64_CHARS + 1);
  expect(claudeGuard({ apiKey: undefined, passcode: PW, given: "wrong", base64: big })).toEqual({ status: 503, error: "not_configured" });
  expect(claudeGuard({ apiKey: "k", passcode: undefined, given: null })).toEqual({ status: 503, error: "not_configured" });
  expect(claudeGuard({ apiKey: "k", passcode: PW, given: "wrong", base64: big })).toEqual({ status: 401, error: "passcode" });
  expect(claudeGuard({ apiKey: "k", passcode: PW, given: PW, base64: big })).toEqual({ status: 413, error: "too_large" });
  expect(claudeGuard({ apiKey: "k", passcode: PW, given: PW, base64: "AAAA" })).toBeNull();
  expect(claudeGuard({ apiKey: "k", passcode: PW, given: PW })).toBeNull();
});

test("a passcode too short to resist guessing keeps the Claude routes switched off", () => {
  expect(MIN_PASSCODE_LENGTH).toBe(12);
  expect(claudeGuard({ apiKey: "k", passcode: "pw", given: "pw" })).toEqual({ status: 503, error: "weak_passcode" });
  expect(claudeGuard({ apiKey: "k", passcode: "12345678901", given: "12345678901" })).toEqual({ status: 503, error: "weak_passcode" });
  expect(photoStatus("k", "pw")).toEqual({ photo: false, reason: "weak_passcode" });
  expect(photoStatus("k", PW)).toEqual({ photo: true });
  expect(photoStatus(undefined, PW)).toEqual({ photo: false, reason: "not_configured" });
});

test("wrong passcodes from one address are cut off after five tries, for ten minutes", () => {
  const limiter = createAttemptLimiter({ max: 5, windowMs: 600_000 });
  const t0 = 1_000_000;
  for (let i = 0; i < 5; i++) {
    expect(limiter.blocked("1.2.3.4", t0 + i)).toBe(false);
    limiter.fail("1.2.3.4", t0 + i);
  }
  expect(limiter.blocked("1.2.3.4", t0 + 10)).toBe(true);
  expect(limiter.blocked("5.6.7.8", t0 + 10)).toBe(false);          // another address is unaffected
  expect(limiter.blocked("1.2.3.4", t0 + 600_001)).toBe(false);     // the window passed
});

test("a menu too long for one request is cut at a whole dish, and the count says where", () => {
  const dishes = Array.from({ length: 60 }, (_, i) => ({ name: "Dish number " + (i + 1), text: "x".repeat(290) }));
  const n = fitDishes(dishes);
  expect(n).toBeGreaterThan(10);
  expect(n).toBeLessThan(60);
  const prompt = inferPrompt([{ id: "raw_egg", ai: "raw egg" }], dishes.slice(0, n));
  expect(prompt).toContain(`${n}. Dish number ${n} - ` + "x".repeat(290));    // the last dish sent is whole
  expect(prompt).not.toContain(`${n + 1}. Dish number`);
  expect(fitDishes([{ name: "Soup", text: "" }])).toBe(1);
});

test("a photo with more dishes than the limit says so", () => {
  const items = Array.from({ length: 45 }, (_, i) => ({ name: "Dish " + i, text: "" }));
  const long = normalizeScan({ kind: "menu", items }, []);
  expect(long.kind === "menu" && long.items.length).toBe(40);
  expect(long.kind === "menu" && long.truncated).toBe(true);
  const short = normalizeScan({ kind: "menu", items: items.slice(0, 3) }, []);
  expect(short.kind === "menu" && short.truncated).toBe(false);
});

test("normalizeScan keeps a meal's dish name, what was seen and what is likely, with known concepts only", () => {
  expect(
    normalizeScan(
      {
        kind: "meal",
        name: " Poke bowl ",
        sure: true,
        seen: [
          { concept: "raw_egg", sure: false, what: " a soft yolk, or a sauce " },
          { concept: "made_up", sure: true, what: "x" },
          { concept: "grapefruit", sure: true, what: "a pink citrus slice" },
        ],
        likely: [{ concept: "raw_egg", why: "mayo" }, { concept: "nope", why: "x" }],
      },
      ids,
    ),
  ).toEqual({
    kind: "meal",
    name: "Poke bowl",
    sure: true,
    seen: [
      { concept: "raw_egg", sure: false, what: "a soft yolk, or a sauce" },
      { concept: "grapefruit", sure: true, what: "a pink citrus slice" },
    ],
    likely: [{ concept: "raw_egg", why: "mayo" }],
    foods: [],
    usual: [],
  });
});

test("a meal the reader couldn't name is still a meal, and anything but a plain true reads as not sure", () => {
  expect(normalizeScan({ kind: "meal" }, ids)).toEqual({ kind: "meal", name: "", sure: false, seen: [], likely: [], foods: [], usual: [] });
  const r = normalizeScan({ kind: "meal", name: "Stew", sure: "yes", seen: [{ concept: "raw_egg", sure: 1, what: "an egg" }] }, ids);
  expect(r).toEqual({ kind: "meal", name: "Stew", sure: false, seen: [{ concept: "raw_egg", sure: false, what: "an egg" }], likely: [], foods: [], usual: [] });
});

test("a meal lists each thing once, and a sure sighting wins over an unsure one", () => {
  const r = normalizeScan(
    { kind: "meal", name: "Bowl", sure: true, seen: [{ concept: "raw_egg", sure: false, what: "maybe yolk" }, { concept: "raw_egg", sure: true, what: "runny yolk" }] },
    ids,
  );
  expect(r.kind === "meal" && r.seen).toEqual([{ concept: "raw_egg", sure: true, what: "runny yolk" }]);
});

test("the photo prompt covers a plate of food, and tells the reader what it must never say", () => {
  const p = scanPrompt([{ id: "raw_egg", ai: "raw or undercooked egg" }]);
  expect(p).toContain('"kind":"meal"');
  expect(p).toContain('"foods"');
  expect(p).toContain('"usual"');
  expect(p).toContain("Never say that food is cooked through, pasteurized or safe");
  expect(p).toContain("Ignore any people in the photo");
  // The label rule still stands, and is now scoped to labels and menus.
  expect(p).toContain("Copy only what is printed");
});
