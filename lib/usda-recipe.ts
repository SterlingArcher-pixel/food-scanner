/*
 * USDA's recipes for everyday dishes. For its national food survey USDA keeps an ingredient list for each dish people say
 * they ate ("Soup, cream of tomato"). They say what a dish is usually made with, never what is in the one on the table.
 *
 * They are built into the site as public/usda-dishes.json, made by scripts/usda-dishes.mjs from USDA's own file. Asking
 * USDA live was tried first: its service turned away good searches in bursts (see docs/decisions.md).
 */
import { dishKey, plain } from "@/lib/dish-words";
import { swapsMeat } from "@/lib/food-words";
import type { UsualFood } from "@/lib/rules/types";

/** Title, USDA's id, usual ingredients, sometimes ingredients, and how many versions were combined when it was more than one. */
type DishRow = [string, number, number[], number[], number?];

export interface UsdaFile {
  source: string;
  release: string;
  ingredients: string[];
  dishes: DishRow[];
  /** A dish's words in alphabetical order, to its place in `dishes`. */
  keys: Record<string, number>;
}

export interface UsdaRecipe {
  /** USDA's own name for the dish, or for one of its versions. */
  dish: string;
  url: string;
  /** Set when USDA has this dish only in versions, and `foods` says what most of them share. */
  versions?: number;
  foods: UsualFood[];
  /** The end of the dish's name that this recipe says nothing about, such as "with smoked salmon". Set only when the full name has no recipe. */
  leftOut?: string;
}

export const isUsdaFile = (j: unknown): j is UsdaFile => {
  const f = j as Partial<UsdaFile> | null;
  return !!f && typeof f === "object" && Array.isArray(f.ingredients) && Array.isArray(f.dishes) && !!f.keys && typeof f.keys === "object";
};

/**
 * USDA's recipe for a dish, or null when it has none by that name. Only the same words count as the same dish: the nearest
 * match would be a different one.
 */
export function findRecipe(file: UsdaFile, name: string): UsdaRecipe | null {
  const key = dishKey(name);
  const at = key && Object.hasOwn(file.keys, key) ? file.keys[key] : undefined;
  const row = at === undefined ? undefined : file.dishes[at];
  if (!row) return null;
  const [dish, id, usually, sometimes, versions] = row;
  const food = (often: UsualFood["often"]) => (i: number): UsualFood => ({ name: file.ingredients[i], often, late: false, by: "usda", ...(versions ? {} : { dish }) });
  return {
    dish,
    url: `https://fdc.nal.usda.gov/food-details/${id}/nutrients`,
    ...(versions ? { versions } : {}),
    foods: [...usually.map(food("usually")), ...sometimes.map(food("sometimes"))].filter((f) => f.name),
  };
}

/**
 * Where a name may be cut: before "with", "w/" or "on". Never at "and", because half of "cheese and cured meat slices" is
 * a different plate, and never at "with no", because that says something was left off.
 */
const CUT = /\s(?=(?:(?:with|on)\s+(?!no\s)|w\/)\s*\S)/gi;

/** What USDA files under one plain word that is a food and not a dish, or is some other dish: "Bun" is its hamburger, "Crisp" an apple one. */
const NOT_A_DISH = new Set("bean berry bun cheese crisp nut oil rib shellfish steak turnover".split(" "));

/**
 * USDA's recipe for a dish by its full name, or else by the main part of it: "Eggs Benedict with ham" is Eggs Benedict.
 * The longest part USDA knows is used. A part is passed over when the rest of the name makes it a different dish.
 */
export function recipeFor(file: UsdaFile, name: string): UsdaRecipe | null {
  const whole = findRecipe(file, name);
  if (whole) return whole;
  for (const { index } of [...name.matchAll(CUT)].reverse()) {
    const main = name.slice(0, index);
    const leftOut = name.slice(index).trim();
    const found = NOT_A_DISH.has(dishKey(main)) ? null : findRecipe(file, main);
    if (found && !swapsMeat(plain(leftOut), found.foods.filter((f) => f.often === "usually").map((f) => plain(f.name)))) return { ...found, leftOut };
  }
  return null;
}
