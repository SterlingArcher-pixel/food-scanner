/* A photo of a plate of food: confirming the dish, and saying what a photo can't show. Kept out of the screen so it can be tested. */
import type { ScanResult } from "@/lib/claude";
import { norm, parseMenu } from "@/lib/rules/engine";
import type { Flag, Hint, Item, PlateFood, Rule, Sighting, UsualFood } from "@/lib/rules/types";

/**
 * Where a meal photo stands. The dish name is required before anything is checked, because the name does
 * work a photo can't: a Paloma looks like any pale drink.
 */
export interface MealState {
  /** The dish name the photo reader gave. Empty when it couldn't tell. */
  read: string;
  /** What is in the name box now. Starts as `read`. */
  line: string;
  /** "ask": is it this dish, yes or no. "type": the name box is open. "done": confirmed, and checked. */
  step: "ask" | "type" | "done";
  seen: Sighting[];
  /** What the reader thinks its own dish usually contains. Applies only while the name is still the one it read. */
  hints: Hint[];
  /** Every food the reader saw. The person can take one off, or settle one it wasn't sure of. */
  foods: PlateFood[];
  /** Foods the person added because the photo reader missed them. They count as stated. */
  added: string[];
  /** What the reader thinks its own dish is commonly made with. Like `hints`, it follows the name it read. */
  usual: UsualFood[];
}

export type MealAction =
  /** also: a food still in the box when the button was tapped. It is added, not lost. */
  | { type: "yes"; also?: string }
  | { type: "type" }
  | { type: "line"; text: string }
  | { type: "check"; also?: string }
  | { type: "change" }
  | { type: "add"; food: string }
  /** keep: it is in there. Not keep: it isn't, so take it off. */
  | { type: "food"; food: string; keep: boolean };

/** How many foods a person can add to one plate, and how long each may be. */
const ADDED_FOODS = 12;
export const ADDED_CHARS = 40;

/** Turn a meal photo read into the screen's state. A name the reader wasn't sure of is offered for editing, never as a yes or no. */
export function scanToMeal(scan: Extract<ScanResult, { kind: "meal" }>): { meal: MealState; status: string } {
  const confident = Boolean(scan.name) && scan.sure;
  const status = confident
    ? "Read your meal photo. Confirm the dish below."
    : scan.name
      ? "Read your meal photo, but the dish isn't certain. Check the name below."
      : "Read your meal photo, but couldn't tell what the dish is. Type its name below.";
  return { meal: { read: scan.name, line: scan.name, step: confident ? "ask" : "type", seen: scan.seen, hints: scan.likely, foods: scan.foods || [], added: [], usual: scan.usual || [] }, status };
}

const same = (a: string, b: string) => norm(a).trim() === norm(b).trim();

export function mealReduce(before: MealState, action: MealAction): MealState {
  const also = action.type === "yes" || action.type === "check" ? action.also : undefined;
  const meal = also?.trim() ? mealReduce(before, { type: "add", food: also }) : before;
  switch (action.type) {
    case "yes":
      return meal.read ? { ...meal, line: meal.read, step: "done" } : meal;
    case "type":
    case "change":
      return { ...meal, step: "type" };
    case "line":
      return { ...meal, line: action.text };
    case "check":
      return meal.line.trim() ? { ...meal, step: "done" } : meal;
    case "add": {
      // A comma or a line break would split it into two when the rules read it.
      const food = action.food.replace(/[\s,;|]+/g, " ").trim().slice(0, ADDED_CHARS).trim();
      const known = [...meal.added, ...meal.foods.filter((f) => f.sure).map((f) => f.name)].some((f) => same(f, food));
      if (!food || known || meal.added.length >= ADDED_FOODS) return meal;
      return { ...meal, added: [...meal.added, food] };
    }
    case "food": {
      const it = (name: string) => same(name, action.food);
      if (action.keep) {
        return { ...meal, foods: meal.foods.map((f) => (it(f.name) ? { ...f, sure: true } : f)), seen: meal.seen.map((s) => (it(s.what) ? { ...s, sure: true } : s)) };
      }
      return { ...meal, foods: meal.foods.filter((f) => !it(f.name)), seen: meal.seen.filter((s) => !it(s.what)), added: meal.added.filter((f) => !it(f)) };
    }
  }
}

/** Every food known to be on the plate: the ones seen for certain and the ones the person added. */
export function mealFoodNames(meal: MealState): string[] {
  return [...meal.foods.filter((f) => f.sure).map((f) => f.name), ...meal.added];
}

/** The dish as it was typed or confirmed, without the foods the person added. This is all that is ever looked up elsewhere. */
export function mealDishName(meal: MealState): string {
  return parseMenu(meal.line)[0]?.name.trim() ?? "";
}

/** True while the dish is still the one the photo reader named, so its own guesses about it apply. */
export function mealAsRead(meal: MealState): boolean {
  return Boolean(meal.read) && same(mealDishName(meal), meal.read);
}

/** What goes to the rules. Null until the dish is confirmed, so nothing is checked on a name nobody agreed to. */
export function mealItem(meal: MealState, /** What was looked up for this dish since the photo was read. */ more: UsualFood[] = []): Item | null {
  if (meal.step !== "done") return null;
  const dish = parseMenu(meal.line)[0];
  if (!dish || !dish.name.trim()) return null;
  const asRead = mealAsRead(meal);
  return {
    name: dish.name,
    text: [dish.text, ...meal.added].filter(Boolean).join(", "),
    hints: asRead ? meal.hints : [],
    seen: meal.seen,
    foods: meal.foods,
    usual: [...more, ...(asRead ? meal.usual : [])],
  };
}

/**
 * What no photo of a plate can show, as short lines. Each names the rules it stands for and is left out when
 * none of them is on for this person, or when every one of them already raised a flag on this meal.
 */
/** A rule's label as it reads mid-sentence. Seville is a place, so it keeps its capital. */
const mid = (label: string) => (/^Seville/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1));
const orList = (labels: string[]) => [labels[0], ...labels.slice(1).map(mid)].join(" or ");

const BLIND: { ids: string[]; text: (labels: string[]) => string }[] = [
  {
    ids: ["grapefruit", "grapefruit_label", "pomegranate", "seville", "starfruit", "pomelo", "pomelo_cyc", "clementine"],
    text: (labels) =>
      labels.length > 2
        ? `${labels[0]}, ${mid(labels[1])} or another fruit on your medication's list, in a drink, sauce, glaze or marinade.`
        : `${orList(labels)} in a drink, sauce, glaze or marinade.`,
  },
  { ids: ["raw_egg"], text: () => "Raw egg in a dressing, sauce or dessert." },
  { ids: ["unpasteurized"], text: () => "Whether cheese, milk or juice is pasteurized." },
  { ids: ["raw_meat", "raw_fish"], text: () => "Whether meat, fish or shellfish is cooked through." },
];

const MEAT = /(?<![a-z])(?:meat|beef|pork|chicken|turkey|lamb|veal|duck|goat|venison|bison|sausages?|chorizo|bacon|ham|steaks?|burgers?|meatballs?|brisket|ribs|carnitas|barbacoa|gyro)(?![a-z])/;
const FISH = /(?<![a-z])(?:fish|salmon|tuna|cod|tilapia|halibut|trout|shrimps?|prawns?|crab|lobster|clams?|mussels?|oysters?|scallops?|squid|calamari|octopus|seafood|shellfish)(?![a-z])/;
const EGG = /(?<![a-z])eggs?(?![a-z])/;
/** Words that make a meat, fish or egg name something else. */
const NOT_ANIMAL = /plant[- ]based|vegan|vegetarian|veggie|meatless|(?<![a-z])(?:soy|tofu|seitan|tempeh|mock|imitation|substitute|broth|stock|sauce|noodles?)(?![a-z])/;

/** One line for meat and one for fish that is on the plate: a photo can't show whether it is cooked through. */
function cookedLines(open: Rule[], foods: string[]): string[] {
  const out: string[] = [];
  for (const [id, kind] of [["raw_meat", MEAT], ["raw_fish", FISH]] as const) {
    const rule = open.find((r) => r.id === id);
    const on = foods.filter((f) => kind.test(norm(f)) && !NOT_ANIMAL.test(norm(f)));
    if (rule && on.length) out.push(`Whether ${on.length > 1 ? "these are" : "this is"} cooked through: ${on.join(", ")}.${rule.safer ? " Safer: " + mid(rule.safer) : ""}`);
  }
  return out;
}

export function mealBlindSpots(rules: Rule[], flags: Flag[], /** The foods known to be on the plate. */ foods: string[] = []): string[] {
  const flagged = new Set(flags.map((f) => f.rule.id));
  const out: string[] = [];
  for (const b of BLIND) {
    const open = rules.filter((r) => b.ids.includes(r.id) && !flagged.has(r.id));
    // Two rules can share a label (grapefruit has one for each kind of source). A food already flagged under one isn't open under the other.
    const flaggedLabels = new Set(flags.filter((f) => b.ids.includes(f.rule.id)).map((f) => f.rule.label));
    const labels = [...new Set(open.map((r) => r.label))].filter((l) => !flaggedLabels.has(l));
    if (!labels.length) continue;
    // The plate holds meat or fish by name, so the line names it and gives the rule's own safer choice instead of speaking in general.
    const named = b.ids.includes("raw_meat") ? cookedLines(open, foods) : [];
    out.push(...(named.length ? named : [b.text(labels)]));
    if (b.ids.includes("raw_egg") && foods.some((f) => EGG.test(norm(f)) && !NOT_ANIMAL.test(norm(f)))) out.push("Whether the egg is cooked until the yolk and white are firm.");
  }
  if (rules.some((r) => r.kind === "team")) {
    out.push("Foods on your care team's list that nobody has named. The photo reader is never told what is on it, so add any food it missed.");
  }
  return out;
}
