import { describe, expect, test } from "vitest";
import { normalizeScan, type ScanResult } from "@/lib/claude";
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
