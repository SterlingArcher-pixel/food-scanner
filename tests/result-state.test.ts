import { expect, test } from "vitest";
import { hasIngredientText, resultState } from "@/lib/result-state";

test("a product with no ingredients never reads as no flags", () => {
  expect(resultState("product", "", "", 0)).toBe("empty");
  expect(resultState("product", "Mystery Bar", "", 0)).toBe("needs_ingredients");
  expect(resultState("product", "Mystery Bar", "   \n", 0)).toBe("needs_ingredients");
  expect(resultState("product", "Deli Turkey", "", 1)).toBe("flags");
  expect(resultState("product", "Granola", "Oats, honey", 0)).toBe("no_flags");
  expect(resultState("menu", "", "", 0)).toBe("empty");
});

test("label statements alone are not an ingredient list", () => {
  expect(resultState("product", "Garden Veggie Wrap", "Keep refrigerated", 0)).toBe("needs_ingredients");
  expect(resultState("product", "Garden Veggie Wrap", "Pasteurized. Keep refrigerated.\nBest by 12/31/26", 0)).toBe("needs_ingredients");
  expect(resultState("product", "Garden Veggie Wrap", "Fully cooked, ready to eat", 0)).toBe("needs_ingredients");
  expect(resultState("product", "Queso", "Pasteurized milk, salt, enzymes\nKeep refrigerated", 0)).toBe("no_flags");
  expect(hasIngredientText("Ingredients:")).toBe(false);
  expect(hasIngredientText("Ingredients: oats, honey")).toBe(true);
});

test("a photo that read no ingredient list stays unchecked, whatever else was printed", () => {
  // The scan said no ingredient list was read, so the text can only be front-of-pack wording.
  expect(resultState("product", "Garden Veggie Wrap", "Net wt 8 oz. Family recipe since 1982", 0, false)).toBe("needs_ingredients");
  expect(resultState("product", "Garden Veggie Wrap", "Net wt 8 oz. Family recipe since 1982", 0, true)).toBe("no_flags");
});

test("a dish with only a name is name-only, not no flags", () => {
  expect(resultState("menu", "Chef's Special", "", 0)).toBe("name_only");
  expect(resultState("menu", "Steak Tartare", "", 1)).toBe("flags");
  expect(resultState("menu", "Pancakes", "buttermilk, maple syrup", 0)).toBe("no_flags");
});

test("with no ingredient list, the note says where the flags did come from", async () => {
  const { noListNote } = await import("@/lib/result-state");
  expect(noListNote(["name"])).toBe("These flags come from the name alone. No ingredient list was checked. Add it or photograph the label.");
  expect(noListNote(["category"])).toBe(
    "These flags come from the product's Open Food Facts category alone. No ingredient list was checked. Add it or photograph the label.",
  );
  expect(noListNote(["name", "category"])).toBe(
    "These flags come from the name and the product's Open Food Facts category. No ingredient list was checked. Add it or photograph the label.",
  );
});
