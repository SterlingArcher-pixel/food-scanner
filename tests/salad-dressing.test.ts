import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import FlagCard from "@/components/FlagCard";
import { scanPrompt, type ScanResult } from "@/lib/claude";
import { mealBlindSpots, mealDishName, mealFoodNames, mealItem, mealReduce, scanToMeal } from "@/lib/meal";
import { activeRules, builtInConcepts, checkItem } from "@/lib/rules/engine";
import type { Profile, UsualFood } from "@/lib/rules/types";

/*
 * One photo of a "Japanese Caesar" was read three times on the live site on 29 December 2026. All three called it a butter
 * lettuce salad, which is what it looks like, and none raised a card. The first two foods lists here are the reader's own.
 */
const nobody: Profile = { meds: [], team: "" };
const rules = activeRules(nobody);
type Food = [name: string, sure: boolean];
const guess = (name: string, often: UsualFood["often"]): UsualFood => ({ name, often, late: false, by: "claude" });

function plate(name: string, foods: Food[], usual: UsualFood[] = [], sure = true) {
  const scan = { kind: "meal", name, sure, seen: [], likely: [], usual, foods: foods.map(([n, s]) => ({ name: n, sure: s })) } as unknown as Extract<ScanResult, { kind: "meal" }>;
  const read = scanToMeal(scan).meal;
  const meal = mealReduce(read, { type: read.step === "ask" ? "yes" : "check" });
  const flags = checkItem(mealItem(meal)!, rules, nobody, "meal").flags;
  return { egg: flags.find((f) => f.rule.id === "raw_egg"), lines: mealBlindSpots(rules, flags, mealFoodNames(meal), meal.foods.filter((f) => !f.sure).map((f) => f.name), mealDishName(meal)) };
}
const SALAD: Food[] = [["butter lettuce", true], ["sliced radish", true], ["dried seaweed pieces", true], ["toasted breadcrumbs", false], ["chopped chives", true], ["sesame seeds", false]];
const text = (f: Parameters<typeof FlagCard>[0]["flag"]) => renderToStaticMarkup(createElement(FlagCard, { flag: f })).replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");

describe("a leafy salad with a creamy dressing asks about raw egg on a card", () => {
  test("the bowl of dressing beside the salad", () => {
    const { egg, lines } = plate("Butter lettuce salad with radish and seaweed", [...SALAD, ["creamy dressing in side bowl", true]], [], false);
    expect(egg).toMatchObject({ level: "ask", evidence: "unsure", matched: "creamy dressing in side bowl" });
    expect(lines.join(" ")).not.toMatch(/raw egg/i); // said once, on the card
  });
  test("even when the reader isn't sure of the dressing", () => {
    expect(plate("Butter lettuce salad with radish and nori", [...SALAD, ["creamy mustard dressing in side bowl", false]]).egg).toMatchObject({ level: "ask", matched: "creamy mustard dressing in side bowl" });
  });
  test("a real chicken Caesar that was read as a grilled chicken salad", () => {
    expect(plate("Grilled chicken salad with cucumber and tomato", [["grilled chicken", true], ["lettuce", true], ["cucumber", true], ["creamy herb dressing", true]]).egg?.level).toBe("ask");
  });
  test("when the bowl was missed but the reader says this salad usually has one", () => {
    expect(plate("Butter lettuce and radish salad", SALAD, [guess("creamy dressing", "usually")]).egg).toMatchObject({ level: "ask", evidence: "ai" });
    expect(plate("Butter lettuce and radish salad", SALAD, [guess("creamy dressing", "sometimes")]).egg).toBeUndefined();
  });
  test("the card says what was seen and what a photo can't show, and never that there is egg in it", () => {
    const t = text(plate("Butter lettuce salad", [...SALAD, ["creamy dressing", true]]).egg!);
    expect(t).toContain("Seen: creamy dressing");
    expect(t).toContain("Caesar dressing and homemade mayonnaise are often made with raw egg yolk. A photo can't show whether this one is.");
    expect(t).not.toContain("Could be");
    expect(t).not.toContain("isn't clear enough");
  });
});

describe("other plates are left as they were", () => {
  test.each<[string, Food[]]>([
    ["Coleslaw", [["shredded cabbage", true], ["creamy dressing", true]]],
    ["Japanese-style potato salad with carrot", [["potato", true], ["carrot", true], ["mayonnaise dressing", true]]],
    ["Macaroni salad", [["elbow macaroni", true], ["creamy mayonnaise dressing", true]]],
    ["Macaroni salad with carrot", [["elbow macaroni", true], ["carrot", true], ["lettuce leaf", true], ["creamy mayonnaise dressing", true]]],
    ["Poke bowl", [["rice", true], ["mixed greens", true], ["orange creamy sauce", true]]],
    ["Hamburger", [["beef patty", true], ["lettuce", true], ["creamy white sauce", true]]],
  ])("%s keeps its line and gets no card", (name, foods) => {
    expect(plate(name, foods).egg).toBeUndefined();
  });
  test("a dressing that isn't made with egg raises nothing", () => {
    for (const d of ["balsamic vinaigrette", "glossy dressing", "brown dressing", "creamy vegan dressing", "creamy yogurt dressing", "creamy tahini dressing", "olive oil"])
      expect(plate("Green salad", [["mixed greens", true], [d, true]]).egg, d).toBeUndefined();
  });
  test("the dish's real name still gives the fuller reason", () => {
    expect(plate("Japanese Caesar salad with miso dressing", [...SALAD, ["creamy dressing", true]]).egg).toMatchObject({ evidence: "typical", inferWhy: "Caesar dressing is traditionally made with raw egg yolk." });
  });
});

test("the reader is told to look for what is served beside the food, without being handed a kind of dressing", () => {
  const prompt = scanPrompt(builtInConcepts());
  expect(prompt).toContain("small bowls, cups and ramekins, the ones at the edge of the photo included");
  expect(prompt).toContain("say whether it looks creamy or clear");
});
