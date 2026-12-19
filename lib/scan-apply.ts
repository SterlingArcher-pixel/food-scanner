/* What happens to the screen's fields after a photo read or a Claude answer. Kept out of the component so it can be tested. */
import type { ScanResult } from "@/lib/claude";
import { MENU_MAX_LINES } from "@/lib/limits";
import { hasIngredientText } from "@/lib/result-state";
import { checkItem } from "@/lib/rules/engine";
import type { Hint, ItemResult, Profile, Rule } from "@/lib/rules/types";

export interface ProductFields {
  brand: string;
  name: string;
  text: string;
}

/**
 * Turn a product photo read into the screen's fields. `ingredientsRead` is false when the photo showed
 * no ingredient list, so label statements alone are never treated as a checked product.
 */
export function scanToProduct(
  scan: Extract<ScanResult, { kind: "product" }>,
  /** What the screen already holds. A photo of just the ingredient panel shows no name, so a name a barcode found is kept. */
  current: ProductFields = { brand: "", name: "", text: "" },
): {
  fields: ProductFields;
  ingredientsRead: boolean;
  status: string;
} {
  const ingredientsRead = hasIngredientText(scan.ingredients);
  const text = [scan.ingredients, scan.notes].filter(Boolean).join("\n");
  const status = ingredientsRead
    ? "Read the label. Check the name and ingredients below against the package."
    : "No ingredient list was readable in that photo. Photograph the ingredient panel, or type it.";
  const keep = !scan.name && !scan.brand;
  return { fields: { brand: keep ? current.brand : scan.brand, name: keep ? current.name : scan.name, text }, ingredientsRead, status };
}

/**
 * Check a product. The brand is part of what's shown, but only the product name and its text go to the rules:
 * a brand called Sprouts is not a food.
 */
export function productResult(
  fields: ProductFields,
  rules: Rule[],
  profile: Profile,
  /** Rules the looked-up product's Open Food Facts categories point at. */
  tagged: { concept: string; name: string }[] = [],
): ItemResult {
  const result = checkItem({ name: fields.name.trim(), text: fields.text, tagged }, rules, profile, "product");
  return { ...result, name: [fields.brand.trim(), fields.name.trim()].filter(Boolean).join(" ") };
}

/** The category tags a barcode lookup returned, with the product name they came with. */
export interface HeldTags {
  name: string;
  hits: { concept: string; name: string }[];
}

/**
 * The tags that apply to what is on screen now. They came with one product, so they apply only while the name
 * field still holds that product's name. Type or photograph a different product and they stop applying.
 */
export function tagsFor(held: HeldTags | null, name: string): { concept: string; name: string }[] {
  return held && held.name.trim() === name.trim() ? held.hits : [];
}

/** Add new likely-ingredient hints to the ones already held. Nothing found earlier is dropped. */
export function mergeHints(prev: Record<string, Hint[]>, next: Record<string, Hint[]>): Record<string, Hint[]> {
  const out: Record<string, Hint[]> = { ...prev };
  for (const [dish, hints] of Object.entries(next)) {
    const have = out[dish] || [];
    out[dish] = [...have, ...hints.filter((h) => !have.some((x) => x.concept === h.concept))];
  }
  return out;
}

/** How many menu lines fall past the limit and were left unchecked. */
export function menuOverflow(text: string): number {
  const lines = String(text || "")
    .split(/\n+/)
    .filter((l) => l.trim()).length;
  return Math.max(0, lines - MENU_MAX_LINES);
}
