/* A photo of a plate of food: confirming the dish, and saying what a photo can't show. Kept out of the screen so it can be tested. */
import type { ScanResult } from "@/lib/claude";
import { plain, single } from "@/lib/dish-words";
import { cheeseKind, EGG, FISH, hidesFilling, MEAT, NOT_ANIMAL, withoutNamesakes } from "@/lib/food-words";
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
  /** Foods the person took off. A second photo doesn't put them back. */
  removed?: string[];
  /** 2 once a second photo of the same plate has been read. */
  photos?: number;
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
      return { ...meal, added: [...meal.added, food], removed: meal.removed?.filter((f) => !same(f, food)) };
    }
    case "food": {
      const it = (name: string) => same(name, action.food);
      if (action.keep) {
        return { ...meal, foods: meal.foods.map((f) => (it(f.name) ? { ...f, sure: true } : f)), seen: meal.seen.map((s) => (it(s.what) ? { ...s, sure: true } : s)) };
      }
      return {
        ...meal,
        foods: meal.foods.filter((f) => !it(f.name)),
        seen: meal.seen.filter((s) => !it(s.what)),
        added: meal.added.filter((f) => !it(f)),
        removed: [...(meal.removed ?? []), action.food],
      };
    }
  }
}

/** A food's words, one of each thing, so "onions" and "Onion" are the same food. */
const foodWords = (name: string) => plain(name).split(/[^a-z]+/).filter(Boolean).map(single);
const foodKey = (name: string) => foodWords(name).join(" ");

/** Words for how a food is cut, cooked or set out. They describe a food and never make it another one, as "coconut" does to milk. */
const DESCRIBES = new Set(
  "baked boiled browned chopped cooked creamy crispy crumbled cubed cut diced dried fresh fried grated grilled ground melted minced mixed piece pink raw roasted runny sauteed scrambled seared seasoned shredded sliced small soft spiced steamed whole".split(" "),
);

/** The fuller of two names for one food, or null when they may be two foods. "Browned ground meat" is a fuller "meat". */
function fuller(a: string, b: string): string | null {
  const [x, y] = [foodWords(a), foodWords(b)];
  if (x.join(" ") === y.join(" ")) return a;
  const [short, long, name] = x.length < y.length ? [x, y, b] : [y, x, a];
  const extra = long.slice(0, long.length - short.length);
  const ends = long.slice(-short.length).join(" ") === short.join(" ");
  return short.length && extra.length && ends && extra.every((w) => DESCRIBES.has(w)) ? name : null;
}

/** The first list, then whatever the second has that the first doesn't. */
const joinBy = <T>(a: T[], b: T[], key: (x: T) => string): T[] => [...a, ...b.filter((x) => !a.some((y) => key(y) === key(x)))];

/**
 * Put a second photo of the same plate together with the first. It only ever adds: a food the first photo showed stays,
 * and so does everything the person has settled, added, taken off or typed since.
 */
export function mealSecond(meal: MealState, scan: Extract<ScanResult, { kind: "meal" }>): MealState {
  const off = new Set((meal.removed ?? []).map(foodKey));
  const mine = new Set(meal.added.map(foodKey));

  const foods = meal.foods.map((f) => ({ ...f }));
  const renamed = new Map<string, string>();
  for (const next of scan.foods ?? []) {
    if (off.has(foodKey(next.name)) || mine.has(foodKey(next.name))) continue;
    const at = foods.find((f) => fuller(f.name, next.name));
    if (!at) {
      foods.push({ ...next });
      continue;
    }
    const name = fuller(at.name, next.name)!;
    renamed.set(foodKey(at.name), name).set(foodKey(next.name), name);
    at.name = name;
    at.sure = at.sure || next.sure;
  }

  // A sighting carries the name of its row, so taking the row off takes the sighting with it.
  const asRow = (s: Sighting): Sighting => ({ ...s, what: renamed.get(foodKey(s.what)) ?? s.what });
  const seen = meal.seen.map(asRow);
  for (const next of scan.seen.filter((s) => !off.has(foodKey(s.what))).map(asRow)) {
    const at = seen.findIndex((s) => s.concept === next.concept);
    if (at < 0) seen.push(next);
    else if (next.sure && !seen[at].sure) seen[at] = next;
  }

  const both: MealState = { ...meal, foods, seen, photos: 2 };
  // The name is still open while it is the reader's own and hasn't been confirmed. A guess never replaces a sure one.
  const open = meal.step !== "done" && same(meal.line, meal.read);
  if (scan.name && same(scan.name, meal.read)) {
    return { ...both, hints: joinBy(meal.hints, scan.likely, (h) => h.concept), usual: joinBy(meal.usual, scan.usual ?? [], (u) => foodKey(u.name)) };
  }
  if (scan.name && open && (scan.sure || meal.step === "type")) {
    // What a dish is usually made with belongs to its name, so a new name brings its own list.
    return { ...both, read: scan.name, line: scan.name, step: scan.sure ? "ask" : "type", hints: scan.likely, usual: scan.usual ?? [] };
  }
  return both;
}

const andList = (words: string[]) => (words.length > 1 ? words.slice(0, -1).join(", ") + " and " + words[words.length - 1] : words.join(""));

/** What the second photo added, in one line. Never says the list is now complete. */
export function secondLine(before: MealState, after: MealState): string {
  const fresh = after.foods.filter((f) => !before.foods.some((b) => fuller(b.name, f.name)));
  return fresh.length
    ? `Read both photos. The second one added ${andList(fresh.map((f) => (f.sure ? "" : "maybe ") + f.name))}. Check the list below.`
    : "Read both photos. The second one added no new foods. Check the list below, because a photo can still miss something.";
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

/** What is held against CDC's outbreak notices: the dish by name, then every food seen on the plate or added to it. */
export function plateEntries(meal: MealState): { label: string; name: string; text: string; served: true }[] {
  if (meal.step !== "done") return [];
  const dish = parseMenu(meal.line)[0];
  if (!dish || !dish.name.trim()) return [];
  const food = (name: string, sure = true) => ({ label: sure ? name : `${name} (not sure)`, name, text: "", served: true as const });
  return [{ label: dish.name, name: dish.name, text: dish.text, served: true }, ...meal.foods.map((f) => food(f.name, f.sure)), ...meal.added.map((f) => food(f))];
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

const kindOf = (food: string) => withoutNamesakes(norm(food));

/** Dressings and sauces that are often made with egg that is never cooked. */
const EGGY = /(?<![a-z])(?:dressing|aioli|mayo(?:nnaise)?|caesar|remoulade|tartare? sauce|creamy(?: [a-z]+)? sauce)(?![a-z])/;
const NO_EGG = /vegan|(?<![a-z])egg[- ]?(?:free|less)(?![a-z])|vinaigrette/;

/** One line for meat and one for fish that is on the plate: a photo can't show whether it is cooked through. */
function cookedLines(open: Rule[], foods: string[]): string[] {
  const out: string[] = [];
  for (const [id, kind] of [["raw_meat", MEAT], ["raw_fish", FISH]] as const) {
    const rule = open.find((r) => r.id === id);
    const on = foods.filter((f) => kind.test(kindOf(f)) && !NOT_ANIMAL.test(norm(f)));
    if (rule && on.length) out.push(`Whether ${on.length > 1 ? "these are" : "this is"} cooked through: ${on.join(", ")}.${rule.safer ? " Safer: " + mid(rule.safer) : ""}`);
  }
  return out;
}

/** One line for fresh cheeses the plate names, and one for a cheese that could be a kind on CDC's list. A cheese with a card of its own is left out. */
function cheeseLines(foods: string[], flags: Flag[]): string[] {
  const carded = new Set(flags.map((f) => norm(f.matched)));
  const open = foods.filter((f) => !carded.has(norm(f)));
  const named = open.filter((f) => cheeseKind(norm(f)) === "named");
  // Either cheese card already asks what kind it is and how it was made.
  const asked = flags.some((f) => f.rule.id === "queso_fresco" || f.rule.id === "soft_cheese");
  const which = asked ? [] : open.filter((f) => cheeseKind(norm(f)) === "which");
  const out: string[] = [];
  if (named.length) out.push(`Whether ${named.length > 1 ? "these are" : "this is"} made with pasteurized milk: ${named.join(", ")}. Safer: the pasteurized version.`);
  if (which.length) out.push(`Which cheese this is: ${which.join(", ")}. Queso fresco is a riskier choice even when it's pasteurized, and so is a soft or blue cheese made from raw milk.`);
  return out;
}

export function mealBlindSpots(rules: Rule[], flags: Flag[], /** The foods known to be on the plate. */ foods: string[] = [], /** Foods the reader wasn't sure of that nobody has settled. */ maybe: string[] = [], /** The dish as confirmed. */ dish = ""): string[] {
  const flagged = new Set(flags.map((f) => f.rule.id));
  // A line about a food on this plate says more than a general one, so those come first.
  const named: string[] = [];
  const out: string[] = [];
  for (const b of BLIND) {
    const open = rules.filter((r) => b.ids.includes(r.id) && !flagged.has(r.id));
    // Two rules can share a label (grapefruit has one for each kind of source). A food already flagged under one isn't open under the other.
    const flaggedLabels = new Set(flags.filter((f) => b.ids.includes(f.rule.id)).map((f) => f.rule.label));
    const labels = [...new Set(open.map((r) => r.label))].filter((l) => !flaggedLabels.has(l));
    if (!labels.length) continue;
    // The plate holds meat or fish by name, so the line names it and gives the rule's own safer choice instead of speaking in general.
    const cooked = b.ids.includes("raw_meat") ? cookedLines(open, foods) : [];
    // A dressing is asked about even as a guess: naming the dish is what would have raised it, and a photo often can't.
    const eggy = b.ids.includes("raw_egg") ? [...foods, ...maybe].filter((f) => EGGY.test(norm(f)) && !NO_EGG.test(norm(f))) : [];
    if (eggy.length) named.push(`Whether ${eggy.length > 1 ? "these are" : "this is"} made with raw egg, as Caesar dressing, aioli and homemade mayonnaise often are: ${eggy.join(", ")}. Safer: made with pasteurized eggs.`);
    named.push(...cooked);
    const cheeses = b.ids.includes("unpasteurized") ? cheeseLines([...new Set([...foods, ...maybe])], flags) : [];
    named.push(...cheeses);
    if (!cooked.length && !eggy.length && !cheeses.length) out.push(b.text(labels));
    if (b.ids.includes("raw_egg") && foods.some((f) => EGG.test(norm(f)) && !NOT_ANIMAL.test(norm(f)))) named.push("Whether the egg is cooked until the yolk and white are firm.");
  }
  // A closed sandwich shows its bread. Whatever is in it is asked about only when no filling was seen at all.
  if (rules.some((r) => r.id === "deli_meat") && !flagged.has("deli_meat") && !flagged.has("pate") && hidesFilling(norm([dish, ...foods].join(", ")), [...foods, ...maybe].map(norm))) {
    named.push("What is inside the bread or wrap, such as cold deli meat or pâté. Open it and take a second photo, or add the filling above.");
  }
  if (rules.some((r) => r.kind === "team")) {
    out.push("Foods on your care team's list that nobody has named. The photo reader is never told what is on it, so add any food it missed.");
  }
  return [...named, ...out];
}
