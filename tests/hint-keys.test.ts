import { expect, test } from "vitest";
import { parseMenu } from "@/lib/rules/engine";
import { forDish, mergeHints, perDish, scanToMenu } from "@/lib/scan-apply";

const salt = [{ concept: "potassium_chloride", why: "Reduced-sodium soups often use it." }];

test("two dishes with the same name don't share one guess", () => {
  // Found on the live site: plain tomato soup got the note meant for the reduced-sodium one.
  const menu = parseMenu("Tomato soup\nTomato soup - reduced sodium");
  const held = perDish(menu, [undefined, salt]);
  expect(forDish(held, menu[0], menu)).toEqual([]);
  expect(forDish(held, menu[1], menu)).toEqual(salt);
});

test("the same line under two headings is two dishes", () => {
  const menu = parseMenu("Cold Subs:\nTurkey\nHot Subs:\nTurkey");
  const cold = [{ concept: "deli_meat", why: "Cold sliced turkey." }];
  const held = perDish(menu, [cold, undefined]);
  expect(forDish(held, menu[0], menu)).toEqual(cold);
  expect(forDish(held, menu[1], menu)).toEqual([]);
});

test("adding a description to a dish doesn't lose what was found for it, while its name is the only one like it", () => {
  const before = parseMenu("Tomato soup");
  const held = perDish(before, [salt]);
  const after = parseMenu("Tomato soup - with basil\nPho");
  expect(forDish(held, after[0], after)).toEqual(salt);
  // Once a second dish has that name, the guess can't be tied to either by name alone.
  const two = parseMenu("Tomato soup - with basil\nTomato soup - spicy");
  expect(forDish(held, two[0], two)).toEqual([]);
});

test("a menu photo's guesses land on the right dish, and a second look adds without dropping", () => {
  const read = scanToMenu({
    kind: "menu",
    truncated: false,
    items: [
      { name: "Tomato soup", text: "", section: "", likely: [] },
      { name: "Tomato soup", text: "reduced sodium", section: "", likely: salt },
    ],
  });
  const menu = parseMenu(read.text);
  expect(forDish(read.hints, menu[0], menu)).toEqual([]);
  expect(forDish(read.hints, menu[1], menu)).toEqual(salt);
  const more = mergeHints(read.hints, perDish(menu, [undefined, [{ concept: "raw_egg", why: "x" }]]));
  expect(forDish(more, menu[1], menu).map((h) => h.concept)).toEqual(["potassium_chloride", "raw_egg"]);
});
