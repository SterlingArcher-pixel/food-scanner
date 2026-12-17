import { expect, test } from "vitest";
import { resultState } from "@/lib/result-state";

test("a product with no ingredients never reads as no flags", () => {
  expect(resultState("product", "", "", 0)).toBe("empty");
  expect(resultState("product", "Mystery Bar", "", 0)).toBe("needs_ingredients");
  expect(resultState("product", "Mystery Bar", "   \n", 0)).toBe("needs_ingredients");
  expect(resultState("product", "Deli Turkey", "", 1)).toBe("flags");
  expect(resultState("product", "Granola", "Oats, honey", 0)).toBe("no_flags");
  expect(resultState("menu", "", "", 0)).toBe("empty");
  expect(resultState("menu", "Pancakes", "", 0)).toBe("no_flags");
});
