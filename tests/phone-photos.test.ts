import { describe, expect, test } from "vitest";
import { claudeLogLine, normalizeScan, scanPrompt, type ScanResult } from "@/lib/claude";
import { EMPTY_PLATE } from "@/lib/messages";
import { mealItem, mealReduce, scanToMeal } from "@/lib/meal";
import { activeRules, builtInConcepts, checkItem, ruleForFood } from "@/lib/rules/engine";
import type { Profile } from "@/lib/rules/types";

/*
 * What 150 phone photos from USDA's SNAPMe set turned up on 29 December 2026. Each case is what the photo reader really
 * answered for one of them, cut down to the foods that matter. The photos themselves are not kept.
 */
const ids = builtInConcepts().map((c) => c.id);
const onTacrolimus: Profile = { meds: ["tac"], team: "" };
const rules = activeRules(onTacrolimus);
type Food = [food: string, sure: boolean, concept?: string];
type Usual = { food: string; often: "usually" | "sometimes"; when?: string; concept?: string; why?: string };

/** A plate the way it reaches the screen: read, tidied, confirmed by the person, then checked. */
function plate(name: string, foods: Food[], usual: Usual[] = []) {
  const scan = normalizeScan({ kind: "meal", name, sure: true, foods: foods.map(([food, sure, concept]) => ({ food, sure, concept: concept || "" })), usual }, ids) as Extract<ScanResult, { kind: "meal" }>;
  const meal = mealReduce(scanToMeal(scan).meal, { type: "yes" });
  return checkItem(mealItem(meal)!, rules, onTacrolimus, "meal").flags.map((f) => `${f.rule.id} ${f.level} ${f.evidence}`);
}

describe("a published list of named products is read by its own words, never by the reader's say-so", () => {
  test("a tea bag tagged tulsi is not on the herbal list, though the reader filed it there", () => {
    expect(plate("Tulsi green tea", [["brewed tulsi green tea", true, "herbal"], ["tea bag", true]])).toEqual([]);
  });
  test("nor is a tea the reader only thinks is herbal", () => {
    expect(plate("Tea", [["herbal tea", false, "herbal"]])).toEqual([]);
  });
  test("a herb the hospital sheet names is still found", () => {
    expect(plate("Tea", [["chamomile tea", true, "herbal"]])).toEqual(["herbal check seen"]);
    expect(plate("Tea", [["chamomile tea", true]])).toEqual(["herbal check seen"]);
  });
  test("the kidney foundation's list works the same way", () => {
    expect(plate("Tea", [["lemon balm tea", true, "herbal_nkf"]])).toEqual([]);
    expect(plate("Tea", [["peppermint tea", true, "herbal_nkf"]])).toEqual(["herbal_nkf check seen"]);
  });
  test("a dark juice is not one of the four juices the sheet names", () => {
    expect(plate("Glass of juice", [["dark purple juice", true, "listed_juice"]])).toEqual([]);
    expect(plate("Glass of juice", [["noni juice", true, "listed_juice"]])).toEqual(["listed_juice check seen"]);
  });
  test("a guess about the recipe has to name something on the list too", () => {
    expect(plate("Detox tea", [["tea", true]], [{ food: "dried herbs", often: "usually", concept: "herbal", why: "Herbal blends vary." }])).toEqual([]);
    expect(plate("Detox tea", [["tea", true]], [{ food: "ginseng root", often: "usually", concept: "herbal", why: "Detox blends usually hold ginseng." }])).toEqual(["herbal ask ai"]);
  });
  test("and so does a guess about a dish on a menu", () => {
    const menu = (why: string) => checkItem({ name: "Evening tea", text: "", hints: [{ concept: "herbal", why }] }, rules, onTacrolimus, "menu").flags.map((f) => `${f.rule.id} ${f.level}`);
    expect(menu("Herbal teas can interact with medicines.")).toEqual([]);
    expect(menu("Evening blends usually hold chamomile.")).toEqual(["herbal ask"]);
  });
  test("a food in a dish's list is marked only when its name is on the list", () => {
    expect(ruleForFood({ name: "tulsi tea", concept: "herbal" }, rules)).toBeUndefined();
    expect(ruleForFood({ name: "ginseng tea", concept: "herbal" }, rules)?.id).toBe("herbal");
  });
  test("a single food the reader isn't sure of is still asked about", () => {
    // Grapefruit is one food, not a list. "Could this be grapefruit?" is the question worth asking.
    expect(plate("Breakfast plate", [["pink citrus segments", false, "grapefruit"]])).toEqual(["grapefruit ask unsure"]);
  });
});

describe("one food on its own is still food", () => {
  // Three whole tangerines came back as "not a plate of food", so the fruit rule never saw them.
  test("the reader is told that a whole fruit or a single drink counts", () => {
    const prompt = scanPrompt(builtInConcepts());
    expect(prompt).toContain("or one food or drink on its own, such as a whole fruit");
    expect(prompt).not.toContain("of prepared food or drink");
    expect(prompt).toContain("a whole tangerine or a small orange");
  });
  test("a whole tangerine then gets the card its rule gives", () => {
    expect(plate("Tangerine", [["whole tangerine", true, "clementine"]])).toEqual(["clementine check dish"]);
  });
  test("and a fruit that might be one is asked about", () => {
    expect(plate("Whole citrus fruit", [["tangerine or small orange", false, "clementine"]])).toEqual(["clementine ask unsure"]);
  });
});

describe("an empty plate is called empty, and no dish is guessed from what is left on it", () => {
  const kind = (name: string, sure: boolean, foods: Food[], usual: Usual[] = []) =>
    normalizeScan({ kind: "meal", name, sure, foods: foods.map(([food, s, concept]) => ({ food, sure: s, concept: concept || "" })), usual }, ids).kind;

  test("the reader's own answer that a plate is empty is kept", () => {
    expect(normalizeScan({ kind: "empty" }, ids)).toEqual({ kind: "empty" });
  });
  test("the reader is told what an empty plate is", () => {
    expect(scanPrompt(builtInConcepts())).toContain('is empty, or holds only crumbs, smears or drips of what was eaten, reply: {"kind":"empty"}');
  });
  test.each<[string, string, Food[], Usual[]]>([
    ["a plate with a yellow smear", "", [["yellow food residue", false]], []],
    ["a bowl with pesto traces, read as pesto pasta", "Pesto pasta", [["green herb sauce residue", false], ["yellow crumbs", false]], []],
    ["a bowl with oatmeal traces, read as cereal with milk", "Cereal with milk", [["cereal or granola crumbs", false], ["pale tan crumbs", false]], []],
    [
      "a plate of crumbs, read as fried rice and asked about raw egg",
      "Fried rice with seasoned meat",
      [["orange sauce residue", true], ["seasoned rice", false], ["small brown crumbles", false], ["red-brown bits", false]],
      [{ food: "egg", often: "usually", concept: "raw_egg", why: "Eggs are commonly scrambled into fried rice." }],
    ],
  ])("%s", (_what, name, foods, usual) => {
    expect(kind(name, false, foods, usual)).toBe("empty");
  });
  test.each<[string, string, boolean, Food[]]>([
    ["watermelon rinds with flesh left", "Watermelon", true, [["watermelon rind with flesh", true]]],
    ["a tub of cottage cheese the reader isn't sure of", "Cottage cheese", false, [["soft white cheese", false]]],
    ["a dark drink in a mug", "", false, [["dark red drink", false]]],
    ["macaroni under bread crumbs", "Baked macaroni and cheese", false, [["elbow macaroni", true], ["toasted bread crumbs", true]]],
    ["a slice of crumb cake", "Crumb cake", false, [["crumb cake slice", false]]],
    ["a soup the reader is sure of, nearly finished", "Tomato soup", true, [["tomato soup residue", true]]],
    ["chicken with its pan drippings", "Roast chicken", false, [["roast chicken", true], ["pan drippings", false]]],
  ])("still a meal: %s", (_what, name, sure, foods) => {
    expect(kind(name, sure, foods)).toBe("meal");
  });
  test("the screen says so in plain words", () => {
    expect(EMPTY_PLATE).toBe("That looks like an empty plate, bowl or glass. Take the photo before the food is eaten, or type it in.");
  });
  test("the server's one log line names it", () => {
    expect(claudeLogLine("read", { ok: true, kind: "empty", ms: 10 })).toBe("[read] ok kind=empty ms=10");
  });
});
