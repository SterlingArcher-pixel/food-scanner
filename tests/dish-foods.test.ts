import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import DishFoods from "@/components/DishFoods";
import MealCard from "@/components/MealCard";
import { groupFoods } from "@/lib/dish-foods";
import { mealItem, mealReduce, scanToMeal, type MealState } from "@/lib/meal";
import { activeRules, checkItem } from "@/lib/rules/engine";
import type { Profile, UsualFood } from "@/lib/rules/types";

const nobody: Profile = { meds: [], team: "" };
const rules = activeRules(nobody);
const food = (name: string, by: UsualFood["by"], often: UsualFood["often"] = "usually", late = false): UsualFood => ({ name, by, often, late });
const names = (list: UsualFood[]) => list.map((f) => f.name);

test("USDA's list comes first, Claude fills the gaps, and nothing is listed twice", () => {
  const g = groupFoods(
    [food("tomato puree", "usda"), food("heavy cream", "usda"), food("sugar", "usda", "sometimes"), food("Tomatoes", "claude"), food("cream", "claude"), food("garlic", "claude"), food("sugar", "claude"), food("basil", "claude", "sometimes", true)],
    [],
  );
  expect(names(g.usually)).toEqual(["tomato puree", "heavy cream", "garlic"]);
  expect(names(g.sometimes)).toEqual(["sugar"]);
  expect(names(g.late)).toEqual(["basil"]);
});

test("a food already on the plate isn't repeated as a guess", () => {
  const g = groupFoods([food("egg", "claude"), food("onion", "claude"), food("chorizo", "claude", "sometimes"), food("butter", "claude")], ["scrambled egg", "onions"]);
  expect(names(g.usually)).toEqual(["butter"]);
  expect(names(g.sometimes)).toEqual(["chorizo"]);
});

const show = (over: Partial<Parameters<typeof DishFoods>[0]>) =>
  renderToStaticMarkup(createElement(DishFoods, { usual: [], recipe: null, rules, ...over }));

test("the list says where it came from and that it is only what's common", () => {
  const html = show({
    usual: [food("heavy cream", "usda"), food("basil", "claude", "sometimes", true)],
    recipe: { status: "found", recipe: { dish: "Soup, cream of tomato", url: "https://fdc.nal.usda.gov/food-details/2709758/nutrients", foods: [] } },
  });
  expect(html).toContain("What&#x27;s probably in it");
  expect(html).toContain("Usually");
  expect(html).toContain("Added after cooking");
  expect(html).toContain("the heat didn&#x27;t reach");
  expect(html).toContain('href="https://fdc.nal.usda.gov/food-details/2709758/nutrients"');
  expect(html).toContain("Soup, cream of tomato");
  expect(html).toContain("Claude&#x27;s guess");
  expect(html).toContain("not what is in yours");
  expect(html).not.toMatch(/\bsafe\b|\d+\s?%/i);
});

test("a sometimes ingredient a rule is about is marked, with the question to ask", () => {
  const html = show({ usual: [food("blue cheese", "claude", "sometimes", true), food("chives", "claude", "sometimes", true)] });
  expect(html).toMatch(/<mark[^>]*>blue cheese<\/mark>/);
  expect(html).not.toMatch(/<mark[^>]*>chives/);
  expect(html).toContain("If it has blue cheese, ask: Is the cheese pasteurized, and can it be served hot?");
});

test("a recipe file that didn't load reads as an outage, and nothing at all shows no empty list", () => {
  expect(show({ usual: [food("salt", "claude")], recipe: { status: "down" } })).toContain("Couldn&#x27;t load USDA&#x27;s recipes right now.");
  expect(show({ recipe: { status: "down" } })).toContain("Couldn&#x27;t load USDA&#x27;s recipes right now.");
  const none = show({ usual: [food("salt", "claude")], recipe: { status: "none" } });
  expect(none).not.toContain("Couldn");
  expect(none).toContain("USDA has no recipe under this name");
  expect(show({})).toBe("");
});

const scramble = scanToMeal({
  kind: "meal",
  name: "Scrambled eggs with onions",
  sure: true,
  seen: [],
  likely: [],
  foods: [{ name: "egg", sure: true }, { name: "ground meat", sure: false }],
  usual: [food("butter", "claude")],
}).meal;
const card = (meal: MealState) => {
  const item = mealItem(meal);
  return renderToStaticMarkup(createElement(MealCard, { meal, result: item ? checkItem(item, rules, nobody, "meal") : null, blind: [], rules, usual: item?.usual, onAction: () => {} }));
};

test("before anything is checked, the person sees what was read and can say what it missed", () => {
  const html = card(scramble);
  expect(html).toContain("What the photo shows");
  expect(html).toMatch(/aria-label="Take egg off the list"/);
  expect(html).toContain("Could be ground meat");
  expect(html).toMatch(/aria-label="Yes, there is ground meat"/);
  expect(html).toMatch(/aria-label="No, there is no ground meat"/);
  expect(html).toContain("Did it miss anything?");
  for (const quick of ["Meat", "Fish or shellfish", "Cheese", "Sauce or dressing"]) expect(html).toContain(">" + quick + "</button>");
  // Egg is on the list already, so it isn't offered again.
  expect(html).not.toContain(">Egg</button>");
  // The same list is there when the name is being typed.
  expect(card(mealReduce(scramble, { type: "type" }))).toContain("Did it miss anything?");
});

test("an added food shows as the person's own, and the checked meal lists it", () => {
  const added = mealReduce(scramble, { type: "add", food: "chorizo" });
  expect(card(added)).toMatch(/chorizo[^]*You added/);
  const done = card(mealReduce(added, { type: "yes" }));
  expect(done).toContain("chorizo");
  expect(done).toContain("What&#x27;s probably in it");
  expect(done).toContain("butter");
  expect(done).toContain("ground meat (not sure)");
});

test("a food left in the box when the button is tapped is added, not lost", () => {
  expect(mealReduce(scramble, { type: "yes", also: "chorizo" }).added).toEqual(["chorizo"]);
  expect(mealReduce(mealReduce(scramble, { type: "type" }), { type: "check", also: "chorizo" })).toMatchObject({ added: ["chorizo"], step: "done" });
  expect(mealReduce(scramble, { type: "yes", also: "  " }).added).toEqual([]);
});

test("a dish USDA has only in versions says how many, and names one of them", () => {
  const recipe = { dish: "Stew, beef, with potatoes", url: "https://fdc.nal.usda.gov/food-details/1/nutrients", versions: 5, foods: [] };
  expect(show({ usual: [food("beef", "usda")], recipe: { status: "found", recipe } })).toContain("From USDA&#x27;s 5 recipes for this dish, such as");
});
