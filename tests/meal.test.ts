import { expect, test } from "vitest";
import { mealBlindSpots, mealItem, mealReduce, scanToMeal, type MealState } from "@/lib/meal";
import { resultState } from "@/lib/result-state";
import { activeRules, checkItem } from "@/lib/rules/engine";
import type { Profile } from "@/lib/rules/types";

const nobody: Profile = { meds: [], team: "" };
const tac: Profile = { meds: ["tac"], team: "" };
const check = (item: Parameters<typeof checkItem>[0], p: Profile = nobody) => checkItem(item, activeRules(p), p, "meal");
const flag = (r: ReturnType<typeof check>, id: string) => r.flags.find((f) => f.rule.id === id);

test("something plainly seen on the plate is flagged at the rule's own level, and says the photo is where it came from", () => {
  const r = check({ name: "Rice bowl", text: "", seen: [{ concept: "raw_fish", sure: true, what: "cubes of raw tuna" }] });
  const f = flag(r, "raw_fish");
  expect(f?.evidence).toBe("seen");
  expect(f?.level).toBe("avoid");
  expect(f?.matched).toBe("cubes of raw tuna");
  expect(f?.ask).toBe("Is there a fully cooked version?");
  expect(r.verdict).toBe("avoid");
});

test("a look-alike the photo can't settle becomes a question, never an Avoid", () => {
  const r = check({ name: "Avocado toast", text: "", seen: [{ concept: "sprouts", sure: false, what: "small green shoots, sprouts or microgreens" }] });
  const f = flag(r, "sprouts");
  expect(f?.evidence).toBe("unsure");
  expect(f?.level).toBe("ask");
  expect(f?.ask).toContain("without sprouts");
  expect(r.verdict).toBe("check");
});

test("the dish name does the work a photo can't: a Paloma raises grapefruit with nothing seen", () => {
  const r = check({ name: "Paloma", text: "", seen: [] }, tac);
  const f = flag(r, "grapefruit");
  expect(f?.evidence).toBe("typical");
  expect(f?.level).toBe("ask");
  expect(check({ name: "Lime soda", text: "", seen: [] }, tac).flags).toEqual([]);
});

test("a food named in the dish name is flagged as stated, at the rule's level", () => {
  const f = flag(check({ name: "Grapefruit and fennel salad", text: "" }, tac), "grapefruit");
  expect(f?.evidence).toBe("dish");
  expect(f?.level).toBe("avoid");
});

test("what is named beats what is seen, and what is seen beats a guess from the recipe", () => {
  const named = check({ name: "Tuna sashimi", text: "", seen: [{ concept: "raw_fish", sure: true, what: "sliced raw tuna" }] });
  expect(flag(named, "raw_fish")?.evidence).toBe("dish");
  const seen = check({ name: "Eggs Benedict", text: "", seen: [{ concept: "raw_egg", sure: true, what: "a runny yolk" }] });
  expect(flag(seen, "raw_egg")?.evidence).toBe("seen");
  // The recipe's reason is kept beside the sighting, because it says something the photo doesn't.
  expect(flag(seen, "raw_egg")?.inferWhy).toContain("Hollandaise");
  expect(seen.flags.filter((f) => f.rule.id === "raw_egg").length).toBe(1);
});

test("Claude's own guess about a dish shows as likely, as it does on a menu", () => {
  const r = check({ name: "House special", text: "", hints: [{ concept: "raw_egg", why: "Topped with a soft egg." }] });
  expect(flag(r, "raw_egg")?.evidence).toBe("ai");
  expect(flag(r, "raw_egg")?.level).toBe("ask");
});

test("a sighting for a rule that isn't on for this person raises nothing", () => {
  const seen = [{ concept: "grapefruit", sure: true, what: "a grapefruit wedge" }];
  expect(check({ name: "Drink", text: "", seen }, nobody).flags).toEqual([]);
  expect(flag(check({ name: "Drink", text: "", seen }, tac), "grapefruit")?.level).toBe("avoid");
});

test("a meal never reads as no flags", () => {
  expect(resultState("meal", "Plain rice", "", 0)).toBe("cant_tell");
  expect(resultState("meal", "Plain rice", "steamed", 0)).toBe("cant_tell");
  expect(resultState("meal", "Poke bowl", "", 2)).toBe("flags");
  expect(resultState("meal", "", "", 0)).toBe("empty");
});

test("the list of what a photo can't show covers pasteurizing, raw egg and cooking for everyone", () => {
  const blind = mealBlindSpots(activeRules(nobody), []);
  expect(blind.some((b) => /pasteurized/.test(b))).toBe(true);
  expect(blind.some((b) => /Raw egg/.test(b))).toBe(true);
  expect(blind.some((b) => /cooked through/.test(b))).toBe(true);
  // Nobody without a listed medication is told about grapefruit.
  expect(blind.some((b) => /[Gg]rapefruit/.test(b))).toBe(false);
});

test("someone on tacrolimus is told a photo can't show fruit or juice mixed in, first", () => {
  const blind = mealBlindSpots(activeRules(tac), []);
  expect(blind[0]).toMatch(/^Grapefruit/);
  expect(blind[0]).toContain("drink, sauce, glaze or marinade");
});

test("a blind spot that a flag already raises is not said twice", () => {
  const r = check({ name: "Caesar salad", text: "" });
  expect(flag(r, "raw_egg")).toBeTruthy();
  expect(mealBlindSpots(activeRules(nobody), r.flags).some((b) => /Raw egg/.test(b))).toBe(false);
  const paloma = check({ name: "Paloma", text: "" }, tac);
  expect(mealBlindSpots(activeRules(tac), paloma.flags)[0]).not.toMatch(/^Grapefruit/);
});

test("a care-team list is named as something the photo reader is never told", () => {
  const p: Profile = { meds: [], team: "papaya" };
  const blind = mealBlindSpots(activeRules(p), []);
  expect(blind[blind.length - 1]).toContain("care team");
  expect(mealBlindSpots(activeRules(nobody), []).some((b) => /care team/.test(b))).toBe(false);
});

const scan = (over: Partial<{ name: string; sure: boolean }> = {}) =>
  scanToMeal({
    kind: "meal",
    name: "Caesar salad",
    sure: true,
    seen: [{ concept: "deli_meat", sure: false, what: "bits that look like bacon" }],
    likely: [{ concept: "raw_egg", why: "Dressing." }],
    ...over,
  });

test("a confident read asks yes or no; an unsure or missing name goes straight to typing", () => {
  expect(scan().meal.step).toBe("ask");
  expect(scan().status).toContain("Confirm the dish");
  const unsure = scan({ sure: false });
  expect(unsure.meal.step).toBe("type");
  expect(unsure.meal.line).toBe("Caesar salad");
  expect(unsure.status).toContain("isn't certain");
  const none = scan({ name: "", sure: true });
  expect(none.meal.step).toBe("type");
  expect(none.meal.line).toBe("");
  expect(none.status).toContain("couldn't tell");
});

test("nothing is checked until the dish is confirmed, and a blank name can't be confirmed", () => {
  const m = scan().meal;
  expect(mealItem(m)).toBeNull();
  const yes = mealReduce(m, { type: "yes" });
  expect(yes.step).toBe("done");
  expect(mealItem(yes)?.name).toBe("Caesar salad");
  const typing = mealReduce(m, { type: "type" });
  expect(typing.step).toBe("type");
  const blank = mealReduce(mealReduce(typing, { type: "line", text: "   " }), { type: "check" });
  expect(blank.step).toBe("type");
  expect(mealItem(blank)).toBeNull();
});

test("Claude's guesses about the dish apply only while the name is the one it read", () => {
  const yes = mealReduce(scan().meal, { type: "yes" });
  expect(mealItem(yes)?.hints).toEqual([{ concept: "raw_egg", why: "Dressing." }]);
  let m: MealState = mealReduce(yes, { type: "change" });
  expect(m.step).toBe("type");
  m = mealReduce(mealReduce(m, { type: "line", text: "Kale salad - lemon, parmesan" }), { type: "check" });
  const item = mealItem(m);
  expect(item?.name).toBe("Kale salad");
  expect(item?.text).toBe("lemon, parmesan");
  expect(item?.hints).toEqual([]);
  // What was seen in the photo is about the plate, not the name, so it stays.
  expect(item?.seen).toEqual([{ concept: "deli_meat", sure: false, what: "bits that look like bacon" }]);
});

const evr: Profile = { meds: ["evr"], team: "" };

test("a food with two rules, one per kind of source, is caught under whichever is on for this person", () => {
  // Everolimus has its own grapefruit rule. A drink known by name, or a wedge seen on the glass, has to reach it too.
  expect(flag(check({ name: "Paloma", text: "" }, evr), "grapefruit_label")?.evidence).toBe("typical");
  expect(flag(checkItem({ name: "Paloma", text: "" }, activeRules(evr), evr, "menu"), "grapefruit_label")?.level).toBe("ask");
  const seen = check({ name: "Soda", text: "", seen: [{ concept: "grapefruit", sure: true, what: "a grapefruit wedge" }] }, evr);
  expect(flag(seen, "grapefruit_label")?.evidence).toBe("seen");
  const hinted = checkItem({ name: "House spritz", text: "", hints: [{ concept: "grapefruit", why: "Made with grapefruit soda." }] }, activeRules(evr), evr, "menu");
  expect(flag(hinted, "grapefruit_label")?.evidence).toBe("ai");
});

test("what the dish usually contains says more than a look-alike the photo couldn't settle, so it is the one shown", () => {
  const seen = [{ concept: "grapefruit", sure: false, what: "a pink citrus slice, grapefruit or blood orange" }];
  const r = check({ name: "Paloma", text: "", seen }, tac);
  expect(flag(r, "grapefruit")?.evidence).toBe("typical");
  expect(flag(r, "grapefruit")?.level).toBe("ask");
  expect(flag(r, "grapefruit")?.matched).toBe("");
  expect(r.flags.filter((f) => f.rule.label === "Grapefruit").length).toBe(1);
  // With no recipe to go on, the look-alike is still raised as a question.
  expect(flag(check({ name: "House soda", text: "", seen }, tac), "grapefruit")?.evidence).toBe("unsure");
});
