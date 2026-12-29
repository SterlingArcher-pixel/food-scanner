/* Sorting what a dish is commonly made with into the short lists the screen shows. Display only: the rules read the full list. */
import { norm, ruleForFood } from "@/lib/rules/engine";
import type { Rule, UsualFood } from "@/lib/rules/types";

export interface FoodGroups {
  usually: UsualFood[];
  sometimes: UsualFood[];
  /** Added once the cooking is done, usually or sometimes. */
  late: UsualFood[];
}

/** How a food was cut or packed. It doesn't make it another food. "Fresh", "raw", "dried" and "smoked" do, so they aren't here. */
const PREP = /(?<![a-z])(?:canned|chopped|crumbled|diced|grated|minced|shredded|sliced)(?![a-z])/g;
const words = (name: string) => norm(name).replace(PREP, " ").split(/[^a-z]+/).filter(Boolean).map((w) => w.replace(/(?:(?<=o)es|(?<!s)s)$/, ""));
/** True when `part` says no more than `whole` does: "cream" beside "heavy cream", "onion" beside "onions". */
const within = (part: string, whole: string) => {
  const p = words(part);
  const w = words(whole);
  return p.length > 0 && p.every((x) => w.includes(x));
};

/** Meats a fuller name only narrows: "ground beef" and "beef chuck" are beef. "Beef broth" and "beef liver" are something else. */
const MEAT = /^(?:beef|chicken|lamb|pork|turkey|veal)$/;
const CUT = /^(?:breast|brisket|chop|chuck|leg|loin|meat|roast|round|shoulder|sirloin|steak|tenderloin|thigh)$/;
const narrows = (fuller: string, meat: string) => {
  if (!MEAT.test(norm(meat).trim())) return false;
  const w = words(fuller);
  const at = w.indexOf(norm(meat).trim());
  return w.length > 1 && at >= 0 && w.every((x, i) => i === at || CUT.test(x) || (i < at && x === "ground"));
};
/** The bell pepper Claude names is one of the green or red ones USDA lists. */
const plainPepper = (name: string) => /^bell peppers?$/.test(norm(name).trim());
const colorPepper = (name: string) => /^(?:green|red|yellow) (?:bell )?peppers?$/.test(norm(name).trim());

/**
 * `onPlate` is what was seen or stated already, so it isn't repeated as a guess. USDA's entries win over Claude's. A food one
 * of `rules` is about is only ever merged into another that the same rule is about.
 */
export function groupFoods(usual: UsualFood[], onPlate: string[], rules: Rule[] = []): FoodGroups {
  const kept: UsualFood[] = [];
  const about = (f: { name: string; concept?: string }) => ruleForFood(f, rules)?.id;
  for (const f of [...usual.filter((u) => u.by === "usda"), ...usual.filter((u) => u.by === "claude")]) {
    const rule = about(f);
    if (onPlate.some((name) => within(f.name, name) && (!rule || about({ name }) === rule))) continue;
    const at = kept.findIndex((k) => about(k) === rule && (within(f.name, k.name) || (f.by === "claude" && plainPepper(f.name) && colorPepper(k.name))));
    if (at >= 0) {
      // Something to ask about that goes on after the heat is listed there, where the heat didn't reach it.
      if (rule && f.late && !kept[at].late) kept[at] = f;
      continue;
    }
    // The same food twice, and only this one says what to ask about.
    const same = rule ? kept.findIndex((k) => !about(k) && within(f.name, k.name) && within(k.name, f.name)) : -1;
    const vague = kept.findIndex((k) => k.often === f.often && k.late === f.late && about(k) === rule && narrows(f.name, k.name));
    if (same >= 0) kept[same] = f;
    else if (vague >= 0) kept[vague] = f;
    else kept.push(f);
  }
  return {
    usually: kept.filter((f) => !f.late && f.often === "usually"),
    sometimes: kept.filter((f) => !f.late && f.often === "sometimes"),
    late: kept.filter((f) => f.late),
  };
}
