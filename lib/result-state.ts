import type { SourceResult } from "@/lib/recalls/match";
import type { Evidence, Mode } from "@/lib/rules/types";

export type ResultState = "empty" | "needs_ingredients" | "flags" | "no_flags" | "name_only" | "cant_tell";

/** Wording that sits on a package without being an ingredient: storage, cooking and date lines. */
const NOT_INGREDIENTS: RegExp[] = [
  /\bingredients?\b/g,
  /\b(?:un|non[- ]?|not )?pasteuri[sz]ed\b/g,
  /\b(?:keep|store) (?:refrigerated|frozen|cold)(?: after opening)?\b/g,
  /\bmust be refrigerated(?: after opening)?\b/g,
  /\brefrigerated? after opening\b/g,
  /\bno refrigeration(?: needed| required)?\b/g,
  /\bshelf[- ]stable\b/g,
  /\bcook thoroughly\b|\bcook before eating\b|\bmust be cooked\b|\bdo not eat raw\b|\bbake before eating\b/g,
  /\bnot ready[- ]to[- ]eat\b|\bfully cooked\b|\bready[- ]to[- ]eat\b|\bpre-?cooked\b|\bsafe to eat raw\b/g,
  /\b(?:best (?:if used )?(?:by|before)|use by|sell by|freeze by|net wt|net weight|distributed by|product of)\b[^,.;\n]*/g,
];

/**
 * True when the text holds something beyond label statements such as "Keep refrigerated".
 * A front-of-pack line is not an ingredient list, and checking it alone checks nothing.
 */
export function hasIngredientText(text: string): boolean {
  let t = String(text || "").toLowerCase();
  for (const re of NOT_INGREDIENTS) t = t.replace(re, " ");
  return /[a-z]{3,}/.test(t);
}

/**
 * Whether a product's ingredient list was actually checked. `ingredientsRead` is false when a photo read
 * came back without an ingredient list, whatever other wording it found.
 */
export function ingredientsChecked(text: string, ingredientsRead = true): boolean {
  return ingredientsRead && hasIngredientText(text);
}

/**
 * What the result area should say. "No flags found" is only for something that was checked:
 * a product needs an ingredient list, and a dish needs more than its name. A meal photo is never checked in
 * that sense, because what is mixed in and how it was cooked don't show, so it can only end as "can't tell".
 */
export function resultState(mode: Mode, name: string, text: string, flagCount: number, ingredientsRead = true): ResultState {
  if (!name.trim() && !text.trim()) return "empty";
  if (flagCount > 0) return "flags";
  if (mode === "meal") return "cant_tell";
  if (mode === "product") return ingredientsChecked(text, ingredientsRead) ? "no_flags" : "needs_ingredients";
  return text.trim() ? "no_flags" : "name_only";
}

/** Goes with every "No flags found", so it is never the last word on a food. */
export const NEVER_SAFE = "No flags never means safe. A label can't show how the food was stored or handled.";

/** The same for a dish typed or read from a menu. */
export const NEVER_SAFE_MENU = "No flags never means safe. A menu can't show how the food was made, stored or handled.";

/** Whether a recall names something like this product. One that only shares its brand or a food word doesn't count. */
export function recalledFirst(results: SourceResult[]): boolean {
  return results.some((r) => r.status === "ok" && r.hits.some((h) => h.near));
}

/** Where a product's flags came from when no ingredient list was checked. */
function flagsFrom(evidence: Evidence[]): string {
  const category = evidence.includes("category");
  const name = evidence.some((e) => e !== "category");
  return category && name ? "the name and the product's Open Food Facts category" : category ? "the product's Open Food Facts category alone" : "the name alone";
}

/** The note under a product whose flags were raised without an ingredient list: where they came from instead. */
export function noListNote(evidence: Evidence[]): string {
  return `These flags come from ${flagsFrom(evidence)}. No ingredient list was checked. Add it or photograph the label.`;
}

/** The same note for a saved product, which can't be typed into: it has to be scanned again. */
export function savedNoListNote(evidence: Evidence[]): string {
  return `These flags come from ${flagsFrom(evidence)}. No ingredient list is on file. Scan it again to check its ingredients.`;
}
