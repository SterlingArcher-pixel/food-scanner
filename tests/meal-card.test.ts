import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import FlagCard from "@/components/FlagCard";
import MealCard, { MEAL_FORM, MealHead } from "@/components/MealCard";
import { mealBlindSpots, mealItem, mealReduce, scanToMeal, type MealState } from "@/lib/meal";
import { activeRules, checkItem } from "@/lib/rules/engine";
import type { Profile } from "@/lib/rules/types";

const nobody: Profile = { meds: [], team: "" };
const tac: Profile = { meds: ["tac"], team: "" };

/** The band at the top asks the question while a plate is being confirmed. */
const head = (meal: MealState) => (meal.step === "done" ? "" : renderToStaticMarkup(createElement(MealHead, { meal })));
const render = (meal: MealState, p: Profile = nobody) => {
  const rules = activeRules(p);
  const item = mealItem(meal);
  const result = item ? checkItem(item, rules, p, "meal") : null;
  return head(meal) + renderToStaticMarkup(createElement(MealCard, { meal, result, blind: result ? mealBlindSpots(rules, result.flags) : [], onAction: () => {} }));
};

const benedict = scanToMeal({
  kind: "meal",
  name: "Eggs Benedict",
  sure: true,
  seen: [
    { concept: "deli_meat", sure: true, what: "sliced ham" },
    { concept: "sprouts", sure: false, what: "small green shoots, sprouts or microgreens" },
  ],
  likely: [],
}).meal;

test("a confident read asks yes or no before anything is checked", () => {
  const html = render(benedict);
  expect(html).toMatch(/<h1[^>]*><small>This looks like<\/small><span[^>]*>Eggs Benedict<\/span><\/h1>/);
  // Yes and No are at the foot of the screen. Yes sends this form.
  expect(html).toContain(`<form id="${MEAL_FORM}"`);
  expect(html).not.toContain("flag__level");
  expect(html).not.toContain("A photo can&#x27;t show");
});

test("an unsure read opens the name box with the guess in it", () => {
  const unsure = render(scanToMeal({ kind: "meal", name: "Stew", sure: false, seen: [], likely: [] }).meal);
  expect(unsure).toContain("What is this dish?");
  expect(unsure).toContain('value="Stew"');
  expect(unsure).toContain("best guess");
  const none = render(scanToMeal({ kind: "meal", name: "", sure: false, seen: [], likely: [] }).meal);
  expect(none).toContain("couldn&#x27;t tell what this is");
});

test("a confirmed meal shows what was seen, what the name adds, and what a photo can't show", () => {
  const html = render(mealReduce(benedict, { type: "yes" }));
  expect(html).toContain("Seen on the plate");
  expect(html).toContain("Seen in the photo");
  expect(html).toContain("sliced ham");
  expect(html).toContain("Not sure from the photo");
  expect(html).toContain("Could be: ");
  expect(html).toContain("From the dish name");
  expect(html).toContain("Likely, from the typical recipe");
  expect(html).toContain("A photo can&#x27;t show");
  expect(html).toContain("Whether cheese, milk or juice is pasteurized.");
  expect(html).toContain("Ask before you eat: ");
  expect(html).not.toContain("Ask your server");
  expect(html).toContain("Change the dish name");
  // The answer for the meal as a whole is at the top of its card, once.
  expect(html.match(/<h1 class="verdict/g)).toHaveLength(1);
  expect(html).toContain("Ask or check first");
  expect(html).not.toContain("pill");
});

test("a meal with nothing flagged never says no flags found; it says that isn't a clear result", () => {
  const rice = mealReduce(scanToMeal({ kind: "meal", name: "Steamed rice", sure: true, seen: [], likely: [] }).meal, { type: "yes" });
  const html = render(rice, tac);
  expect(html).not.toContain("No flags found");
  expect(html).not.toContain("pill");
  expect(html).toContain("That is not a clear result");
  expect(html).toContain("A photo can&#x27;t show");
  expect(html).toMatch(/Grapefruit, pomegranate or another fruit/);
});

test("a sighting card says the photo is where it came from, and an unsure one says the photo can't settle it", () => {
  const rules = activeRules(nobody);
  const r = checkItem(mealItem(mealReduce(benedict, { type: "yes" }))!, rules, nobody, "meal");
  const card = (id: string) => renderToStaticMarkup(createElement(FlagCard, { flag: r.flags.find((f) => f.rule.id === id)! }));
  expect(card("deli_meat")).toContain("Seen: <mark>sliced ham</mark>");
  expect(card("deli_meat")).toContain("Check it against your plate");
  expect(card("sprouts")).toContain("Could be: <mark>small green shoots, sprouts or microgreens</mark>");
  expect(card("sprouts")).toContain("isn&#x27;t clear enough to tell");
  expect(card("sprouts")).toMatch(/<span class="flag__level">Ask<\/span>/);
});
