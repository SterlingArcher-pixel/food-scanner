import { expect, test } from "vitest";
import { ingredientsChecked, resultState } from "@/lib/result-state";
import { MENU_MAX_LINES } from "@/lib/limits";
import { activeRules, parseMenu } from "@/lib/rules/engine";
import type { Profile } from "@/lib/rules/types";
import { menuOverflow, mergeHints, productResult, scanToProduct } from "@/lib/scan-apply";

const nobody: Profile = { meds: [], team: "" };

test("a front-of-pack photo with no ingredient list doesn't read as checked", () => {
  const r = scanToProduct({ kind: "product", name: "Garden Veggie Wrap", brand: "Acme", ingredients: "", notes: "Keep refrigerated" });
  expect(r.fields).toEqual({ brand: "Acme", name: "Garden Veggie Wrap", text: "Keep refrigerated" });
  expect(r.ingredientsRead).toBe(false);
  expect(r.status).toContain("No ingredient list was readable");
  expect(resultState("product", r.fields.name, r.fields.text, 0, r.ingredientsRead)).toBe("needs_ingredients");
});

test("a photo with an ingredient list reads as checked and keeps the label statements", () => {
  const r = scanToProduct({ kind: "product", name: "Queso", brand: "", ingredients: "Pasteurized milk, salt", notes: "Keep refrigerated" });
  expect(r.fields.text).toBe("Pasteurized milk, salt\nKeep refrigerated");
  expect(r.ingredientsRead).toBe(true);
  expect(r.status).toBe("Read the label. Check the name and ingredients below against the package.");
  expect(ingredientsChecked(r.fields.text, r.ingredientsRead)).toBe(true);
});

test("the brand is shown but never matched against the food rules", () => {
  const rules = activeRules(nobody);
  const chips = productResult({ brand: "Sprouts Farmers Market", name: "Tortilla Chips", text: "corn, sunflower oil, salt" }, rules, nobody);
  expect(chips.name).toBe("Sprouts Farmers Market Tortilla Chips");
  expect(chips.flags).toEqual([]);
  const sprouts = productResult({ brand: "Acme", name: "Alfalfa Sprouts", text: "alfalfa sprouts" }, rules, nobody);
  expect(sprouts.flags.length).toBeGreaterThan(0);
});

test("asking Claude again adds to what a photo already found, and never removes it", () => {
  const before = { caesar: [{ concept: "raw_egg", why: "dressing" }] };
  const after = mergeHints(before, { caesar: [{ concept: "raw_egg", why: "again" }, { concept: "soft_cheese", why: "parmesan" }], poke: [{ concept: "raw_fish", why: "tuna" }] });
  expect(after.caesar).toEqual([{ concept: "raw_egg", why: "dressing" }, { concept: "soft_cheese", why: "parmesan" }]);
  expect(after.poke).toEqual([{ concept: "raw_fish", why: "tuna" }]);
  expect(mergeHints(before, {})).toEqual(before);
});

test("a menu longer than the limit says how many lines were left out", () => {
  const lines = Array.from({ length: 65 }, (_, i) => "Dish " + (i + 1)).join("\n");
  expect(menuOverflow(lines)).toBe(5);
  expect(parseMenu(lines)).toHaveLength(MENU_MAX_LINES);      // the count and the reader agree on the limit
  expect(menuOverflow("One\n\nTwo")).toBe(0);
});

test("a photo of only the ingredient panel keeps the product a barcode already named", () => {
  const known = { brand: "Lay's", name: "Classic", text: "" };
  const r = scanToProduct({ kind: "product", name: "", brand: "", ingredients: "Potatoes, vegetable oil, salt", notes: "" }, known);
  expect(r.fields).toEqual({ brand: "Lay's", name: "Classic", text: "Potatoes, vegetable oil, salt" });
  expect(r.ingredientsRead).toBe(true);
  // A photo that does show a name wins: it is a photo of the thing in hand.
  const other = scanToProduct({ kind: "product", name: "Wavy", brand: "Lay's", ingredients: "Potatoes", notes: "" }, known);
  expect(other.fields.name).toBe("Wavy");
});
