/* What a stranger's test of the live site turned up on 29 December 2026: a pink burger and a grapefruit drink that raised nothing, foods on a plate that were never held against CDC's list, and a red recall banner over one shared word. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { CameraFrame } from "@/components/BarcodeCamera";
import FlagCard from "@/components/FlagCard";
import OutbreakStrip from "@/components/OutbreakStrip";
import RulesTable from "@/components/RulesTable";
import { typingTitle } from "@/components/ScanPanel";
import Setup from "@/components/Setup";
import { normalizeScan, scanPrompt } from "@/lib/claude";
import { mealItem, mealReduce, plateEntries, scanToMeal, type MealState } from "@/lib/meal";
import { matchNotices, type Notice } from "@/lib/outbreaks";
import { matchFda, type FdaRecord } from "@/lib/recalls/fda";
import { activeRules, builtInConcepts, checkItem, parseMenu } from "@/lib/rules/engine";
import type { Profile } from "@/lib/rules/types";

const ids = builtInConcepts().map((c) => c.id);
const tac: Profile = { meds: ["tac"], team: "" };
const none: Profile = { meds: [], team: "" };

/** A plate as the reader gives it, confirmed under its own name. `yes`: the person taps Yes on everything it wasn't sure of. */
function confirmed(name: string, foods: [string, boolean][], yes = false): MealState {
  const s = normalizeScan({ kind: "meal", name, sure: true, usual: [], foods: foods.map(([food, sure]) => ({ food, sure, concept: "" })) }, ids);
  if (s.kind !== "meal") throw new Error("not a meal");
  let m = scanToMeal(s).meal;
  if (yes) for (const [food, sure] of foods) if (!sure) m = mealReduce(m, { type: "food", food, keep: true });
  return mealReduce(m, { type: "yes" });
}
const flags = (name: string, foods: [string, boolean][], p: Profile = tac, yes = false) =>
  checkItem(mealItem(confirmed(name, foods, yes))!, activeRules(p), p, "meal").flags;
const said = (...a: Parameters<typeof flags>) => flags(...a).map((f) => `${f.rule.id} ${f.level} ${f.evidence}`);

describe("a burger that is pink, red or purple inside", () => {
  test("a purple patty is a question by itself, whatever the dish is called, before and after Yes", () => {
    expect(said("Lunch plate", [["dark purple patty", false]])).toEqual(["raw_meat ask unsure"]);
    expect(said("Lunch plate", [["dark purple patty", false]], tac, true)).toEqual(["raw_meat ask unsure"]);
    expect(flags("Cheeseburger and salad", [["dark purple patty", false]]).find((f) => f.rule.id === "raw_meat")?.matched).toBe("dark purple patty");
  });
  test("ground meat that is red or purple inside is as plain as pink", () => {
    for (const food of ["burger patty, red inside", "burger patty, purple inside", "red-centered beef patty", "chicken, reddish center"]) expect(said("Lunch plate", [[food, true]]), food).toEqual(["raw_meat avoid seen"]);
  });
  test("a steak that is red inside is a question, as a pink one is", () => {
    expect(said("Steak", [["sliced steak, red inside", true]])).toEqual(["raw_meat ask unsure"]);
  });
  test("a patty made of plants, a red sauce, a red bun and red chicken are none of that", () => {
    for (const food of ["beet patty", "purple beet burger patty", "pink beet burger", "purple bean patty", "meatballs in red sauce", "red burger bun", "tandoori red chicken", "red curry chicken", "ground beef with red pepper", "patty with red onion"])
      expect(said("Lunch plate", [[food, true]]), food).toEqual([]);
  });
});

describe("a drink that could be grapefruit", () => {
  test("an unnamed drink with an orange or citrus slice, or a pink one, asks about grapefruit, before and after Yes", () => {
    for (const food of ["drink with orange slice", "pink cocktail with citrus wedge", "pink drink", "iced pink juice", "coral cocktail with salt rim"])
      for (const yes of [false, true]) expect(said("Lunch plate", [[food, false]], tac, yes), food).toEqual(["grapefruit ask unsure"]);
    const f = flags("Lunch plate", [["drink with orange slice", false]])[0];
    expect(f.matched).toBe("drink with orange slice");
    expect(f.ask).toBe("Is there grapefruit or grapefruit juice in this?");
    expect(f.inferWhy).toMatch(/could be grapefruit/i);
  });
  test("its card says the drink could be it, not that grapefruit could be a drink", () => {
    const html = renderToStaticMarkup(createElement(FlagCard, { flag: flags("Lunch plate", [["drink with orange slice", false]])[0] }));
    expect(html).toContain("This could be it: ");
    expect(html).not.toContain("Could be: ");
  });
  test("so does a slice of citrus nobody could name, and an orange slice only until it is settled", () => {
    expect(said("Brunch plate", [["pink citrus wedge", true]])).toEqual(["grapefruit ask unsure"]);
    expect(said("Brunch plate", [["orange slices", false]])).toEqual(["grapefruit ask unsure"]);
    expect(said("Brunch plate", [["orange slices", false]], tac, true)).toEqual([]);
    expect(said("Brunch plate", [["orange slices", true]])).toEqual([]);
    // Two real fruit salads were read this way. Mandarins have a rule of their own.
    expect(said("Fruit salad", [["mandarin orange segments", false]])).not.toContain("grapefruit ask unsure");
  });
  test("a drink that says what it is, and lemon or lime, is left alone", () => {
    for (const food of ["orange juice", "iced tea with orange slice", "beer with orange slice", "water with lemon slice", "drink with lime wedge", "clear drink with lemon wedge", "cola", "red wine", "pink lemonade", "strawberry milkshake", "sangria with orange slices", "brown drink with ice", "green citrus wedge"])
      expect(said("Lunch plate", [[food, true]]), food).toEqual([]);
    expect(said("Aperol spritz", [["orange cocktail with orange slice", true]])).toEqual([]);
  });
  test("it is only for a medicine with a grapefruit rule, and a named grapefruit still says Avoid", () => {
    expect(said("Lunch plate", [["drink with orange slice", false]], none)).toEqual([]);
    expect(said("Lunch plate", [["drink with orange slice", false]], { meds: ["evr"], team: "" })).toEqual(["grapefruit_label ask unsure"]);
    expect(said("Lunch plate", [["drink with orange slice", false], ["grapefruit wedge", true]])).toEqual(["grapefruit avoid seen"]);
  });
});

describe("what the photo reader is told", () => {
  const p = scanPrompt(builtInConcepts());
  test("to look at the inside of cut meat, and to list drinks by how they look", () => {
    expect(p).toMatch(/burger patty, pink inside/);
    expect(p).toMatch(/pink, red or purple/);
    expect(p).toMatch(/pink drink with citrus wedge/);
    expect(p).toMatch(/never work out what (?:it|a drink) is made of from its color/i);
  });
  test("never to call anything safe or cooked through", () => expect(p).toMatch(/Never say that food is cooked through, pasteurized or safe/));
});

const notice = (food: string): Notice => ({ food, germ: "Salmonella", when: "Nov 2026", url: "https://www.cdc.gov/" + food.replace(/\W/g, "") });
const LIST = [notice("Alfalfa Sprouts"), notice("Shell Eggs"), notice("Raw Oysters"), notice("Raw Milk Cheese")];
const strip = (m: MealState) =>
  renderToStaticMarkup(
    createElement(OutbreakStrip, { state: { status: "done", ok: true, checkedAt: "2026-12-29T18:00:00Z", notices: LIST, pageUrl: "" }, time: "6:00 PM", entries: plateEntries(m), nameOnly: false, onCheck: () => {} }),
  );
const hits = (html: string) => html.split('class="hit"').length - 1;

describe("foods on the plate are held against CDC's outbreak list", () => {
  test("a food that was seen or added is checked, not only the dish's name", () => {
    let m = confirmed("Breakfast toast", [["alfalfa sprouts", true], ["runny egg yolk", true], ["cream cheese", true]]);
    m = mealReduce(m, { type: "add", food: "oysters" });
    const html = strip(m);
    expect(hits(html)).toBe(3);
    expect(html).toContain("3 recent CDC outbreak notices name a food in this item");
    expect(html).toContain("Matched alfalfa sprouts");
    expect(html).toContain("Matched oysters");
  });
  test("sprouts with no kind named could be the ones in a notice, and a named kind is only that kind", () => {
    for (const food of ["sprouts", "raw sprouts", "mixed sprouts"]) expect(hits(strip(confirmed("Breakfast toast", [[food, true]]))), food).toBe(1);
    for (const food of ["brussels sprouts", "radish sprouts", "bean sprouts", "sprouted bread"]) expect(hits(strip(confirmed("Dinner plate", [[food, true]]))), food).toBe(0);
    // A package can carry the word as a store's name, so there it has to say which sprouts.
    expect(matchNotices(LIST, "Sprouts Organic Oatmeal", "oats")).toEqual([]);
  });
  test("a food nobody settled says so, and one a person took off is gone", () => {
    expect(strip(confirmed("Breakfast toast", [["sprouts or microgreens", false]]))).toContain("Matched sprouts or microgreens (not sure)");
    const m = mealReduce(confirmed("Breakfast toast", [["sprouts", true]]), { type: "food", food: "sprouts", keep: false });
    expect(hits(strip(m))).toBe(0);
  });
  test("one notice is listed once, with everything on the plate that it names", () => {
    const html = strip(confirmed("Poached egg on toast", [["poached egg", true], ["toast", true]]));
    expect(hits(html)).toBe(1);
    expect(html).toContain("Matched Poached egg on toast, poached egg");
  });
});

describe("a recall that shares a word with a product typed without its brand", () => {
  const NOW = Date.parse("2026-12-29T12:00:00Z");
  const rec = (description: string, firm = ""): FdaRecord => ({ description, firm, date: "2024-06-18", number: "F-1", reason: "", codes: "", classification: "Class II" });
  const BARS = rec("Universal Bakery Organic Sunrise Energy Bars 32 oz. and 10 oz. Gluten Free. Ingredients: oats, raisins, orange juice concentrate, sunflower seeds", "Best Express Foods, Inc.");
  const near = (name: string, r: FdaRecord, brand = "") => matchFda([r], { brand, name }, NOW).hits.map((h) => h.near);
  test("one word of its own and an everyday word is related, never the red banner", () => {
    expect(near("Sunrise Citrus Blend juice", BARS)).toEqual([false]);
  });
  test("two words of its own, or every word it has, is still close", () => {
    expect(near("Sunrise Energy Bars", BARS)).toEqual([true]);
    expect(near("Oatfield Honey Granola", rec("Oatfield Honey Oat Granola 12 oz"))).toEqual([true]);
    expect(near("Enoki Mushrooms", rec("Enoki mushrooms 200g"))).toEqual([true]);
    expect(near("Harbor Smoked Salmon Spread", rec("Harbor Nova-Style Smoked Salmon 4 oz"))).toEqual([true]);
  });
  test("with a brand, one word of the product's own is still enough", () => {
    expect(near("Whole Milk Ricotta Cheese", rec("Frigo brand Ricotta, 15 oz"), "Frigo")).toEqual([true]);
  });
});

/* ---- the smaller ones from the same report ---- */

describe("a camera that can't be used", () => {
  const frame = (o: { problem?: "refused" | "unavailable" | "reader"; waited?: boolean; photo?: boolean }) =>
    renderToStaticMarkup(createElement(CameraFrame, { waited: false, photo: true, onType: () => {}, ...o }));
  test("offers the place to type the number that its message speaks of, and so does a long wait", () => {
    for (const problem of ["refused", "unavailable", "reader"] as const)
      for (const photo of [true, false]) expect(frame({ problem, photo }), problem).toMatch(/<button[^>]*class="row"[^>]*><span class="row__name">Type the barcode number<\/span>/);
    expect(frame({ waited: true })).toContain("Type the barcode number");
  });
  test("stays out of the way while the camera is still looking", () => expect(frame({})).not.toContain("Type the barcode number"));
});

test("the typing screen's heading follows the choice under it", () => {
  expect(typingTitle({ number: false, fix: false })).toBe("Type it in");
  expect(typingTitle({ number: false, fix: true })).toBe("Fix what's here");
  expect(typingTitle({ number: true, fix: true })).toBe("Type it in");
  expect(typingTitle({ number: true, fix: false })).toBe("Type it in");
});

test("the last medication choice makes sense beside a listed one, and ticking it is never told as none", () => {
  const html = renderToStaticMarkup(createElement(Setup, { profile: { meds: ["tac", "oth"], team: "" }, firstTime: false, initialStep: "meds", onSave: () => {}, onSkip: () => {}, onClose: () => {} }));
  expect(html).toContain("Something not on this list");
  expect(html).toContain("Steroids, methotrexate, biologics, chemo, or no medicine at all.");
  expect(html).not.toContain("none of these");
  // Tacrolimus with a steroid is an ordinary pair. Both stay ticked.
  for (const id of ["tac", "oth"]) expect(html).toMatch(new RegExp(`<input type="checkbox" id="setup-${id}"[^>]*checked=""`));
});

test("the rules page counts the built-in rules one way, and a care team's own foods apart", () => {
  const table = (team: string) => renderToStaticMarkup(createElement(RulesTable, { profile: { meds: ["tac", "myc"], team } }));
  expect(table("")).toMatch(/\d+ of the 39 rules are on for you\./);
  expect(table("")).not.toContain("care team");
  expect(table("kale\nblack licorice")).toMatch(/\d+ of the 39 rules are on for you\. The 2 foods on your care team&#x27;s list are on too\./);
  expect(table("kale")).toContain("The 1 food on your care team&#x27;s list is on too.");
  expect(table("kale\nblack licorice").match(/(\d+) of the 39/)![1]).toBe(table("").match(/(\d+) of the 39/)![1]);
});

describe("a ready-made sandwich with turkey or ham", () => {
  const pack = (name: string, text = "") => checkItem({ name, text }, activeRules(none), none, "product").flags.map((f) => `${f.rule.id} ${f.level} ${f.evidence}`);
  const menu = (line: string) => parseMenu(line).flatMap((d) => checkItem(d, activeRules(none), none, "menu").flags.map((f) => `${f.rule.id} ${f.level} ${f.evidence}`));
  test("asks about deli meat from its name, with or without an ingredient list", () => {
    for (const name of ["Turkey Gouda On Ciabatta", "Granato Gourmet market Turkey Gouda On Ciabatta", "Ham & Swiss on Rye", "Smoked Turkey Wrap", "Ciabatta with turkey and pesto", "Black Forest Ham Baguette"]) expect(pack(name), name).toEqual(["deli_meat ask typical"]);
    expect(pack("Turkey Gouda On Ciabatta", "ciabatta bread (wheat flour, water, yeast), turkey breast, gouda cheese")).toEqual(["deli_meat ask typical"]);
    const f = checkItem({ name: "Turkey Gouda On Ciabatta", text: "" }, activeRules(none), none, "product").flags[0];
    expect(f.inferWhy).toMatch(/cold, sliced deli meat/);
  });
  test("on a menu too, where the bread is often in the description", () => {
    expect(menu("Turkey Gouda - on toasted ciabatta, pesto mayo")).toContain("deli_meat ask typical");
    expect(menu("Ham and brie baguette")).toContain("deli_meat ask typical");
  });
  test("other turkey and ham, and bread with none, are left alone", () => {
    for (const name of ["Turkey Burger on Brioche Bun", "Ground Turkey", "Turkey Meatball Sub", "Turkey Bacon Croissant", "Ham Steak", "Hamburger on a bun", "Whole Wheat Sandwich Bread", "Vegan Turkey Wrap", "Ciabatta Rolls", "Turkey Gravy"]) expect(pack(name), name).not.toContain("deli_meat ask typical");
    expect(menu("Roast Turkey - mashed potatoes, gravy, dinner roll")).not.toContain("deli_meat ask typical");
    expect(menu("Ham and eggs - choice of croissant or fruit")).not.toContain("deli_meat ask typical");
  });
  test("a name that already says deli meat keeps its firmer flag", () => expect(pack("Deli Turkey Sandwich")).toEqual(["deli_meat check name"]));
});
