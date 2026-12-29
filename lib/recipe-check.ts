/* A recipe: what goes to the rules, and what its ingredient list can't say. Kept out of the screen so it can be tested. */
import { norm } from "@/lib/rules/engine";
import { animalKind, eggy } from "@/lib/meal";
import type { Flag, Item, Rule } from "@/lib/rules/types";

export interface RecipeFields {
  name: string;
  /** The ingredients, one to a line. */
  text: string;
}

const linesOf = (text: string) =>
  text
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);

/** The whole list is one dish. Null while there is nothing to check. */
export function recipeItem(r: RecipeFields): Item | null {
  const name = r.name.trim();
  const text = linesOf(r.text).join("\n");
  return name || text ? { name: name || "Recipe", text } : null;
}

const AMOUNT =
  /^(?:(?:about|approx\.?|a|an|c|half|one|two|three|four|five|six|few|pinch|dash|handful|small|medium|large|extra[- ]large|heaping|scant|level|big|of|x|to|or|plus|cups?|tbsps?|tablespoons?|tsps?|teaspoons?|oz|ounces?|fl|lbs?|pounds?|g|gr|grams?|kg|mg|ml|cl|dl|l|liters?|litres?|quarts?|pints?|cans?|tins?|jars?|packs?|packets?|packages?|pkgs?|bags?|boxe?s?|bottles?|sticks?|slices?|pieces?|heads?|bunch(?:es)?|sprigs?|stalks?|cloves?|knobs?)\.?(?=\s|$)|[\d¼½¾⅐-⅞][\d¼½¾⅐-⅞\s./⁄x×–-]*(?:g|kg|ml|cl|dl|l|oz|lb|lbs)?(?=[\s.]|$)|[-–•*.~/]+)\s*/i;

/** The food in a line of a recipe, without its amount, its size or what is done to it. */
export function foodOf(line: string): string {
  let s = line;
  // Notes in brackets go, and so do brackets inside them. One left open runs to the end of the line.
  for (let i = 0; i < 4; i++) s = s.replace(/\([^()]*\)/g, " ");
  s = s
    .replace(/[()].*$/, " ")
    .replace(/boneless,?\s*(?:and\s+|&\s*)?skinless/i, "boneless")
    .split(",")[0]
    .replace(/\s+/g, " ")
    .trim();
  for (let i = 0; i < 12; i++) {
    const next = s.replace(AMOUNT, "");
    if (next === s || !next.trim()) break;
    s = next.trim();
  }
  return s;
}

/** Cheeses that are often sold in a raw-milk version, and cider. Milk and block cheese from a store are pasteurized as a rule. */
const DAIRY = /(?<![a-z])(?:goat(?:'?s)? cheese|chevre|feta|ricotta|fresh mozzarella|burrata|mascarpone|halloumi|paneer|farmer'?s? cheese|fresh cheese|soft cheese|(?:apple|fresh) cider)(?![a-z])/;
const NOT_DAIRY = /vegan|plant[- ]based|dairy[- ]free|cider vinegar|(?<!un)pasteuri[sz]ed/;

const once = (foods: string[]) => foods.filter((f, i) => foods.findIndex((g) => norm(g) === norm(f)) === i);
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * What to look out for that the list itself can't say: how the eggs and meat are cooked, and what the milk's label reads.
 * Each line belongs to a rule that is on and that nothing here has raised already. The steps aren't read, so none of this
 * is worked out from them.
 */
export function recipeNotes(rules: Rule[], flags: Flag[], text: string): string[] {
  const raised = new Set(flags.map((f) => f.rule.id));
  const open = (id: string) => rules.find((r) => r.id === id && !raised.has(r.id));
  const foods = once(linesOf(text).map(foodOf).filter(Boolean));
  const out: string[] = [];

  const egg = open("raw_egg");
  if (egg) {
    const dressings = foods.filter(eggy);
    if (dressings.length) out.push(`Made with raw egg if it's homemade: ${dressings.join(", ")}.`);
    if (foods.some((f) => animalKind(f) === "egg") && egg.safer) out.push(`Eggs: ${lower(egg.safer.replace(/^Eggs /, ""))}`);
  }
  for (const [id, kind] of [["raw_meat", "meat"], ["raw_fish", "fish"]] as const) {
    const rule = open(id);
    const on = foods.filter((f) => animalKind(f) === kind);
    if (rule && on.length) out.push(`Cook through: ${on.join(", ")}.${rule.safer ? " " + rule.safer : ""}`);
  }
  if (open("unpasteurized")) {
    const dairy = foods.filter((f) => DAIRY.test(norm(f)) && !NOT_DAIRY.test(norm(f)));
    if (dairy.length) out.push(`Look for “pasteurized” on the label: ${dairy.join(", ")}.`);
  }
  return out;
}
