/* A photo of a plate of food: confirming the dish, and saying what a photo can't show. Kept out of the screen so it can be tested. */
import type { ScanResult } from "@/lib/claude";
import { norm, parseMenu } from "@/lib/rules/engine";
import type { Flag, Hint, Item, Rule, Sighting } from "@/lib/rules/types";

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
}

export type MealAction = { type: "yes" } | { type: "type" } | { type: "line"; text: string } | { type: "check" } | { type: "change" };

/** Turn a meal photo read into the screen's state. A name the reader wasn't sure of is offered for editing, never as a yes or no. */
export function scanToMeal(scan: Extract<ScanResult, { kind: "meal" }>): { meal: MealState; status: string } {
  const confident = Boolean(scan.name) && scan.sure;
  const status = confident
    ? "Read your meal photo. Confirm the dish below."
    : scan.name
      ? "Read your meal photo, but the dish isn't certain. Check the name below."
      : "Read your meal photo, but couldn't tell what the dish is. Type its name below.";
  return { meal: { read: scan.name, line: scan.name, step: confident ? "ask" : "type", seen: scan.seen, hints: scan.likely }, status };
}

export function mealReduce(meal: MealState, action: MealAction): MealState {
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
  }
}

/** What goes to the rules. Null until the dish is confirmed, so nothing is checked on a name nobody agreed to. */
export function mealItem(meal: MealState): Item | null {
  if (meal.step !== "done") return null;
  const dish = parseMenu(meal.line)[0];
  if (!dish || !dish.name.trim()) return null;
  const asRead = Boolean(meal.read) && norm(dish.name).trim() === norm(meal.read).trim();
  return { name: dish.name, text: dish.text, hints: asRead ? meal.hints : [], seen: meal.seen };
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
    ids: ["grapefruit", "grapefruit_label", "pomegranate", "seville", "starfruit", "pomelo", "clementine"],
    text: (labels) =>
      labels.length > 2
        ? `${labels[0]}, ${mid(labels[1])} or another fruit on your medication's list, in a drink, sauce, glaze or marinade.`
        : `${orList(labels)} in a drink, sauce, glaze or marinade.`,
  },
  { ids: ["raw_egg"], text: () => "Raw egg in a dressing, sauce or dessert." },
  { ids: ["unpasteurized"], text: () => "Whether cheese, milk or juice is pasteurized." },
  { ids: ["raw_meat", "raw_fish"], text: () => "Whether meat, fish or shellfish is cooked through." },
  { ids: ["turmeric", "ginger"], text: (labels) => `${orList(labels)} in a sauce or spice blend.` },
];

export function mealBlindSpots(rules: Rule[], flags: Flag[]): string[] {
  const flagged = new Set(flags.map((f) => f.rule.id));
  const out: string[] = [];
  for (const b of BLIND) {
    const open = rules.filter((r) => b.ids.includes(r.id) && !flagged.has(r.id));
    // Two rules can share a label (grapefruit has one for each kind of source). A food already flagged under one isn't open under the other.
    const flaggedLabels = new Set(flags.filter((f) => b.ids.includes(f.rule.id)).map((f) => f.rule.label));
    const labels = [...new Set(open.map((r) => r.label))].filter((l) => !flaggedLabels.has(l));
    if (labels.length) out.push(b.text(labels));
  }
  if (rules.some((r) => r.kind === "team")) {
    out.push("Foods on your care team's list. The photo reader is never told what is on it, so add what's in the dish to its name.");
  }
  return out;
}
