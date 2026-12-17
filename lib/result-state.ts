import type { Mode } from "@/lib/rules/types";

export type ResultState = "empty" | "needs_ingredients" | "flags" | "no_flags";

/**
 * What the result area should say. A product with a name but no ingredients must never read as "No flags found":
 * nothing was checked.
 */
export function resultState(mode: Mode, name: string, text: string, flagCount: number): ResultState {
  if (!name.trim() && !text.trim()) return "empty";
  if (flagCount > 0) return "flags";
  if (mode === "product" && !text.trim()) return "needs_ingredients";
  return "no_flags";
}
