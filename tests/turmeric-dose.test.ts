/* Turmeric and ginger are flagged where they are the main ingredient, not where they season food.
   UCLA's list says to limit them without saying how much; a published case of high tacrolimus involved a large daily amount of turmeric. */
import { expect, test } from "vitest";
import { activeRules, checkItem } from "@/lib/rules/engine";
import { mealBlindSpots } from "@/lib/meal";
import type { Item, Mode, Profile } from "@/lib/rules/types";

const tac: Profile = { meds: ["tac"], team: "" };
const ids = (item: Item, mode: Mode) => checkItem(item, activeRules(tac), tac, mode).flags.map((f) => f.rule.id);
const label = (name: string, text: string) => ids({ name, text }, "product");
const menu = (name: string, text = "") => ids({ name, text }, "menu");

test("supplements with turmeric or ginger are flagged", () => {
  expect(label("Turmeric Curcumin", "Turmeric, Turmeric (Curcuminoids), BioPerine. Other ingredients: Cellulose, Silicon Dioxide.")).toContain("turmeric");
  expect(label("Joint capsules", "Curcuma longa root extract, Zingiber officinale root")).toEqual(["turmeric", "ginger"]);
  expect(label("Echinacea Goldenseal", "Proprietary Extract Blend, Echinacea, Goldenseal, Ginger. Other ingredients: Cane Alcohol.")).toContain("ginger");
  expect(label("Greens", "Spinach leaf powder, Turmeric root powder, Kale. Other ingredients: natural Vanilla flavor.")).toContain("turmeric");
});

test("the spice or root itself, and shots and teas made from it, are flagged", () => {
  expect(label("Ground Turmeric", "Turmeric")).toContain("turmeric");
  expect(label("Spice", "haldi powder")).toContain("turmeric");
  expect(label("Organic Ginger Root", "")).toContain("ginger");
  expect(label("Wellness shot", "Turmeric root juice, lemon juice, black pepper")).toContain("turmeric");
  expect(label("Ginger Shot", "Ginger juice, lemon juice, cayenne")).toContain("ginger");
  expect(label("Organic Ginger Tea", "Organic ginger root, organic lemongrass")).toContain("ginger");
});

test("turmeric or ginger seasoning or coloring a food is not flagged", () => {
  expect(label("Yellow Mustard", "Distilled vinegar, water, mustard seed, salt, turmeric, paprika, spice")).not.toContain("turmeric");
  expect(label("Cheddar & salami cheese", "Cultured pasteurized milk, salami, salt, color (paprika and turmeric extract), enzymes")).not.toContain("turmeric");
  expect(label("Gingersnaps", "Wheat flour, sugar, molasses, ginger, cinnamon")).not.toContain("ginger");
  expect(label("Ginger Kombucha", "Kombucha culture, cane sugar, ginger juice, black tea")).not.toContain("ginger");
});

test("on a menu, a dish seasoned with them is not flagged, a drink made from them is", () => {
  for (const [n, t] of [["Chicken tikka masala", ""], ["Dal makhani", "lentils, ginger, cream"], ["Bhaji", "onion, garlic, touch of turmeric"], ["Gyoza", "Pork dumpling w/ soy ginger"], ["Moscow mule", "vodka, ginger beer, lime"], ["Masala chai", ""]])
    expect(menu(n, t), n).toEqual(expect.not.arrayContaining(["turmeric", "ginger"]));
  expect(menu("Turmeric shot")).toContain("turmeric");
  expect(menu("Golden milk latte", "oat milk, honey")).toContain("turmeric");
  expect(menu("Immunity shot", "ginger, turmeric, lemon")).toEqual(expect.arrayContaining(["turmeric", "ginger"]));
  expect(menu("Fresh ginger tea", "honey, lemon")).toContain("ginger");
});

test("a meal photo does not flag turmeric seen on the plate, and doesn't list it as a blind spot", () => {
  const rules = activeRules(tac);
  const res = checkItem({ name: "Turmeric chicken", text: "", seen: [{ concept: "turmeric", sure: true, what: "yellow sauce" }] }, rules, tac, "meal");
  expect(res.flags.map((f) => f.rule.id)).not.toContain("turmeric");
  expect(mealBlindSpots(rules, res.flags).join(" ")).not.toMatch(/turmeric|ginger/i);
});
