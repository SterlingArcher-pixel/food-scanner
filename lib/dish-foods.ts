/* Sorting what a dish is commonly made with into the short lists the screen shows. Display only: the rules read the full list. */
import { norm } from "@/lib/rules/engine";
import type { UsualFood } from "@/lib/rules/types";

export interface FoodGroups {
  usually: UsualFood[];
  sometimes: UsualFood[];
  /** Added once the cooking is done, usually or sometimes. */
  late: UsualFood[];
}

const words = (name: string) => norm(name).split(/[^a-z]+/).filter(Boolean).map((w) => w.replace(/(?:(?<=o)es|(?<!s)s)$/, ""));
/** True when `part` says no more than `whole` does: "cream" beside "heavy cream", "onion" beside "onions". */
const within = (part: string, whole: string) => {
  const w = words(whole);
  return words(part).every((x) => w.includes(x));
};

/** `onPlate` is what was seen or stated already, so it isn't repeated as a guess. USDA's entries win over Claude's. */
export function groupFoods(usual: UsualFood[], onPlate: string[]): FoodGroups {
  const out: FoodGroups = { usually: [], sometimes: [], late: [] };
  const kept: string[] = [...onPlate];
  for (const f of [...usual.filter((u) => u.by === "usda"), ...usual.filter((u) => u.by === "claude")]) {
    if (kept.some((k) => within(f.name, k))) continue;
    kept.push(f.name);
    out[f.late ? "late" : f.often].push(f);
  }
  return out;
}
