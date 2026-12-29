import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST as read } from "@/app/api/read/route";
import MealCard from "@/components/MealCard";
import { askClaude, normalizeScan, secondPrompt, type ScanResult } from "@/lib/claude";
import { fitForReader, MAX_BASE64_CHARS, PHOTO_CHARS, squeeze } from "@/lib/image";
import { mealReduce, mealSecond, scanToMeal, secondLine, type MealState } from "@/lib/meal";
import { photoErrorMessage, SECOND_NOT_SAME, waitStopMessage } from "@/lib/messages";
import { STILL_WAITING_MS, waitLine } from "@/lib/photo-read";
import { builtInConcepts } from "@/lib/rules/engine";

type Meal = Extract<ScanResult, { kind: "meal" }>;
const scan = (over: Partial<Meal>): Meal => ({ kind: "meal", name: "Scrambled eggs with onion", sure: true, seen: [], likely: [], foods: [], usual: [], ...over });
const f = (name: string, sure = true) => ({ name, sure });
const names = (m: MealState) => m.foods.map((x) => x.name);
const first = (over: Partial<Meal> = {}) => scanToMeal(scan({ foods: [f("egg"), f("onion"), f("tomato")], ...over })).meal;

/* ---- how sharp a photo is sent ---- */

test("a phone photo is sent at the most detail the reader uses, and never more", () => {
  const cost = ({ w, h }: { w: number; h: number }) => Math.ceil(w / 28) * Math.ceil(h / 28);
  for (const [w, h] of [[4032, 3024], [3024, 4032], [4032, 2268], [5712, 4284], [3000, 3000], [8000, 1200]]) {
    const at = fitForReader(w, h);
    expect(Math.max(at.w, at.h), `${w}x${h}`).toBeLessThanOrEqual(2576);
    expect(cost(at), `${w}x${h}`).toBeLessThanOrEqual(4784);
    // A little bigger would go over one limit or the other.
    const up = { w: Math.round(at.w * 1.03), h: Math.round(at.h * 1.03) };
    expect(Math.max(up.w, up.h) > 2576 || cost(up) > 4784, `${w}x${h}`).toBe(true);
    expect(at.w / at.h).toBeCloseTo(w / h, 1);
  }
  const usual = fitForReader(4032, 3024);
  expect((usual.w * usual.h) / (1600 * 1200)).toBeGreaterThan(1.85);
});

test("a small photo is never blown up", () => {
  expect(fitForReader(800, 600)).toEqual({ w: 800, h: 600 });
  expect(fitForReader(2016, 1512)).toEqual({ w: 2016, h: 1512 });
});

test("a photo too heavy to send is saved a little more tightly, then made smaller, until it fits", () => {
  const tried: [number, number][] = [];
  const weigh = (perPixel: number) => (w: number, h: number, q: number) => {
    tried.push([w, q]);
    return "x".repeat(Math.round(w * h * q * perPixel));
  };
  expect(squeeze({ w: 1000, h: 1000 }, weigh(1), 900_000)).toHaveLength(800_000);
  expect(tried).toEqual([[1000, 0.8]]);
  tried.length = 0;
  expect(squeeze({ w: 1000, h: 1000 }, weigh(1), 650_000).length).toBeLessThanOrEqual(650_000);
  expect(tried.map((t) => t[0])).toEqual([1000, 1000, 1000]);
  tried.length = 0;
  expect(squeeze({ w: 1000, h: 1000 }, weigh(1), 200_000).length).toBeLessThanOrEqual(200_000);
  expect(tried.at(-1)![0]).toBeLessThan(1000);
});

test("two photos at their heaviest still fit in one request", () => {
  expect(PHOTO_CHARS * 2).toBeLessThanOrEqual(MAX_BASE64_CHARS);
});

/* ---- putting two reads together ---- */

test("a second look adds what the first one missed", () => {
  const both = mealSecond(first(), scan({ name: "Scrambled eggs with ground meat and onion", foods: [f("egg"), f("onions"), f("tomato"), f("ground meat")] }));
  expect(names(both)).toEqual(["egg", "onion", "tomato", "ground meat"]);
  expect(both.read).toBe("Scrambled eggs with ground meat and onion");
  expect(both.line).toBe(both.read);
  expect(both.step).toBe("ask");
  expect(both.photos).toBe(2);
});

test("a second look never takes a food away", () => {
  expect(names(mealSecond(first(), scan({ foods: [f("egg")] })))).toEqual(["egg", "onion", "tomato"]);
  expect(names(mealSecond(first(), scan({ foods: [] })))).toEqual(["egg", "onion", "tomato"]);
});

test("a food the person took off stays off, and one they added isn't listed twice", () => {
  let m = mealReduce(first(), { type: "food", food: "tomato", keep: false });
  m = mealReduce(m, { type: "add", food: "ground meat" });
  const both = mealSecond(m, scan({ foods: [f("egg"), f("Tomatoes"), f("ground meat"), f("cheese")], seen: [{ concept: "x", sure: true, what: "Tomatoes" }] }));
  expect(names(both)).toEqual(["egg", "onion", "cheese"]);
  expect(both.added).toEqual(["ground meat"]);
  expect(both.seen).toEqual([]);
});

test("either photo being sure settles a food, and a Yes is never undone", () => {
  const unsure = first({ foods: [f("egg"), f("ground meat", false)], seen: [{ concept: "raw_meat", sure: false, what: "ground meat" }] });
  const both = mealSecond(unsure, scan({ foods: [f("ground meat")], seen: [{ concept: "raw_meat", sure: true, what: "ground meat" }] }));
  expect(both.foods).toEqual([f("egg"), f("ground meat")]);
  expect(both.seen).toEqual([{ concept: "raw_meat", sure: true, what: "ground meat" }]);
  const yes = mealReduce(unsure, { type: "food", food: "ground meat", keep: true });
  expect(mealSecond(yes, scan({ foods: [f("ground meat", false)] })).foods).toEqual([f("egg"), f("ground meat")]);
});

test("one food described two ways is one row under the fuller name, and two foods stay two", () => {
  const both = mealSecond(
    first({ foods: [f("egg"), f("meat"), f("onion"), f("milk")], seen: [{ concept: "raw_meat", sure: true, what: "meat" }] }),
    scan({ foods: [f("scrambled egg"), f("browned ground meat"), f("green onion"), f("coconut milk"), f("plant-based meat")] }),
  );
  expect(names(both)).toEqual(["scrambled egg", "browned ground meat", "onion", "milk", "green onion", "coconut milk", "plant-based meat"]);
  // The flag follows the row, so Remove takes both.
  expect(both.seen[0].what).toBe("browned ground meat");
  expect(mealReduce(both, { type: "food", food: "browned ground meat", keep: false }).seen).toEqual([]);
  // The fuller name was already there.
  expect(names(mealSecond(first({ foods: [f("runny egg")] }), scan({ foods: [f("egg")] })))).toEqual(["runny egg"]);
});

test("a name the person typed is kept, and so is a sure one when the second look isn't", () => {
  const typed = mealReduce(mealReduce(first(), { type: "type" }), { type: "line", text: "Machaca" });
  expect(mealSecond(typed, scan({ name: "Egg hash" }))).toMatchObject({ line: "Machaca", step: "type" });
  expect(mealSecond(first(), scan({ name: "Egg hash", sure: false }))).toMatchObject({ read: "Scrambled eggs with onion", step: "ask" });
  expect(mealSecond(first(), scan({ name: "", sure: false }))).toMatchObject({ read: "Scrambled eggs with onion", step: "ask" });
  // The first look had no name at all, so a guess is better than an empty box. It is offered for editing.
  expect(mealSecond(first({ name: "", sure: false }), scan({ name: "Egg hash", sure: false }))).toMatchObject({ read: "Egg hash", line: "Egg hash", step: "type" });
});

test("a meal confirmed while the second photo was being read keeps its name and gains the food", () => {
  const done = mealReduce(first(), { type: "yes" });
  const both = mealSecond(done, scan({ name: "Something else", foods: [f("ground meat")] }));
  expect(both).toMatchObject({ step: "done", line: "Scrambled eggs with onion", read: "Scrambled eggs with onion" });
  expect(names(both)).toContain("ground meat");
});

test("guesses about the dish follow its name: the same dish keeps both lists, a new one starts over", () => {
  const u = (name: string) => ({ name, often: "usually" as const, late: false, by: "claude" as const });
  const a = first({ likely: [{ concept: "raw_egg", why: "a" }], usual: [u("butter")] });
  const same = mealSecond(a, scan({ likely: [{ concept: "raw_egg", why: "b" }, { concept: "soft_cheese", why: "c" }], usual: [u("butter"), u("milk")] }));
  expect(same.hints).toEqual([{ concept: "raw_egg", why: "a" }, { concept: "soft_cheese", why: "c" }]);
  expect(same.usual.map((x) => x.name)).toEqual(["butter", "milk"]);
  const other = mealSecond(a, scan({ name: "Beef chili", likely: [{ concept: "soft_cheese", why: "c" }], usual: [u("beans")] }));
  expect(other.hints).toEqual([{ concept: "soft_cheese", why: "c" }]);
  expect(other.usual.map((x) => x.name)).toEqual(["beans"]);
});

test("the line after a second photo says what it added, and never that the plate is clear", () => {
  const a = first();
  expect(secondLine(a, mealSecond(a, scan({ foods: [f("ground meat"), f("cheese", false)] })))).toBe("Read both photos. The second one added ground meat and maybe cheese. Check the list below.");
  expect(secondLine(a, mealSecond(a, scan({ foods: [f("egg")] })))).toBe("Read both photos. The second one added no new foods. Check the list below, because a photo can still miss something.");
});

/* ---- what Claude is asked, and what it may answer ---- */

test("the two-photo question asks for the same list, and has an answer for two different meals", () => {
  const p = secondPrompt(builtInConcepts());
  expect(p).toContain("Image 1");
  expect(p).toContain("Image 2");
  expect(p).toContain('"kind":"meal"');
  expect(p).toContain('{"kind":"different"}');
  expect(p).toContain("Rules for a plate of food");
  expect(p).toContain("Ignore any people in the photo");
  expect(p).not.toContain("tacrolimus");
  expect(p).not.toContain('"kind":"menu"');
  expect(normalizeScan({ kind: "different" }, [])).toEqual({ kind: "different" });
});

test("two photos go to Claude in one call, each with its number", async () => {
  let sent: { messages: { content: { type: string; text?: string; source?: { data: string } }[] }[] } | undefined;
  const fake = (async (_u: string, init: RequestInit) => {
    sent = JSON.parse(String(init.body));
    return new Response(JSON.stringify({ content: [{ type: "text", text: '{"kind":"none"}' }] }));
  }) as unknown as typeof fetch;
  const pic = (base64: string) => ({ mediaType: "image/jpeg", base64 });
  await askClaude({ prompt: "p", images: [pic("AAAA"), pic("BBBB")], apiKey: "k", model: "m", fetchImpl: fake });
  expect(sent!.messages[0].content.map((c) => c.text ?? c.source!.data)).toEqual(["Image 1:", "AAAA", "Image 2:", "BBBB", "p"]);
  await askClaude({ prompt: "p", images: [pic("AAAA")], apiKey: "k", model: "m", fetchImpl: fake });
  expect(sent!.messages[0].content.map((c) => c.text ?? c.source!.data)).toEqual(["AAAA", "p"]);
});

/* ---- the route ---- */

const post = (body: unknown, ip = "10.9.0.1") =>
  read(new Request("http://localhost/api/read", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip }, body: JSON.stringify(body) }));
const jpeg = (base64: string) => ({ mediaType: "image/jpeg", base64 });
let log: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "not-a-real-key");
  log = vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const claude = (value: unknown) => {
  const fake = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => new Response(JSON.stringify({ content: [{ type: "text", text: JSON.stringify(value) }], stop_reason: "end_turn", usage: { input_tokens: 9, output_tokens: 9 } })));
  vi.stubGlobal("fetch", fake);
  return fake;
};

test("the route reads two photos as one meal, in one call, and logs only that there were two", async () => {
  const fake = claude({ kind: "meal", foods: [{ food: "ground meat", sure: true }], name: "Egg hash", sure: true, usual: [] });
  const res = await post({ ...jpeg("AAAA"), second: jpeg("BBBBBB") });
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ kind: "meal", foods: [{ name: "ground meat", sure: true }] });
  expect(fake).toHaveBeenCalledTimes(1);
  const sent = String(fake.mock.calls[0][1].body);
  expect(sent).toContain("BBBBBB");
  expect(sent).toContain("Image 2");
  expect(log.mock.calls.map((c: unknown[]) => c.join(" "))[0]).toMatch(/^\[read\] ok kind=meal photos=2 ms=\d+ chars=10 stop=end_turn in=9 out=9 thought=no$/);
});

test("two photos of different food come back as that, and a broken or oversized second photo is refused before Claude is asked", async () => {
  claude({ kind: "different" });
  expect(await (await post({ ...jpeg("AAAA"), second: jpeg("BBBB") }, "10.9.0.2")).json()).toEqual({ kind: "different" });
  const fake = claude({ kind: "none" });
  for (const second of [{ mediaType: "text/html", base64: "BBBB" }, { mediaType: "image/jpeg", base64: "" }, "BBBB", null]) {
    expect((await post({ ...jpeg("AAAA"), second }, "10.9.0.3")).status, JSON.stringify(second)).toBe(400);
  }
  const half = "A".repeat(Math.floor(MAX_BASE64_CHARS / 2) + 10);
  expect((await post({ ...jpeg(half), second: jpeg(half) }, "10.9.0.4")).status).toBe(413);
  expect(fake).not.toHaveBeenCalled();
});

/* ---- the screen ---- */

test("the button sits with the food list, and only before the dish is checked", () => {
  const second = createElement("button", { type: "button" }, "Add a second photo");
  const html = (meal: MealState) => renderToStaticMarkup(createElement(MealCard, { meal, result: null, blind: [], onAction: () => {}, second }));
  const page = html(first());
  expect(page).toContain("Add a second photo");
  expect(page).toMatch(/another angle, or after you stir it/);
  expect(page.indexOf("What the photo shows")).toBeLessThan(page.indexOf("Add a second photo"));
  expect(html(mealReduce(first(), { type: "type" }))).toContain("Add a second photo");
  // Once both are in, the heading says so.
  expect(html({ ...first(), photos: 2 })).toContain("What the photos show");
  const none = renderToStaticMarkup(createElement(MealCard, { meal: first(), result: null, blind: [], onAction: () => {} }));
  expect(none).not.toContain("second photo");
  expect(none).not.toContain("another angle");
});

test("while a second photo is read, and when it fails, the words say the first list is still there", () => {
  expect(waitLine("second", 0)).toBe("Reading both photos.");
  expect(waitLine("second", STILL_WAITING_MS)).toBe("Still reading both photos. This can take up to a minute.");
  for (const line of [
    ...(["cancelled", "timeout", "unopened", "network"] as const).map((w) => waitStopMessage(w, "second")),
    ...["claude_timeout", "claude_busy", "claude_setup", "claude_reply", "too_large", "too_many_reads", ""].map((c) => photoErrorMessage(c, "second")),
    SECOND_NOT_SAME,
  ]) {
    expect(line).toMatch(/The list from your first photo is still below\.$/);
    expect(line).not.toMatch(/type it in/i);
  }
});
