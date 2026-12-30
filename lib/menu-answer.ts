import { resultState } from "@/lib/result-state";
import type { ItemResult } from "@/lib/rules/types";

/** How many dishes of a menu got each answer. One checked by its name alone is counted apart, so it is never read as having no flags. */
export interface MenuCount {
  avoid: number;
  check: number;
  none: number;
  unchecked: number;
}

export function menuCount(results: ItemResult[]): MenuCount {
  const n: MenuCount = { avoid: 0, check: 0, none: 0, unchecked: 0 };
  for (const r of results) {
    if (resultState("menu", r.name, r.text, r.flags.length) === "name_only") n.unchecked++;
    else n[r.verdict]++;
  }
  return n;
}

const dishes = (n: number) => `${n} ${n === 1 ? "dish" : "dishes"}`;

/** The answer on a whole menu: the worst thing on it, in a few words. Never that a menu is fine. */
export function menuAnswer(results: ItemResult[]): { kind: "avoid" | "check" | "none"; words: string } {
  const n = menuCount(results);
  if (n.avoid) return { kind: "avoid", words: `${dishes(n.avoid)} to avoid` };
  if (n.check) return { kind: "check", words: `${dishes(n.check)} to ask about` };
  if (n.none && n.unchecked) return { kind: "none", words: `No flags found on ${n.none} of ${results.length}` };
  return { kind: "none", words: n.none ? "No flags found" : "Only the names were checked" };
}
