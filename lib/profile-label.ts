import { MEDS } from "@/lib/rules/data";
import type { Profile } from "@/lib/rules/types";

/** The medications on the list that this profile names. "Something else, or none of these" is an answer, not a medication. */
function listed(profile: Profile) {
  return MEDS.filter((m) => m.id !== "oth" && profile.meds.includes(m.id));
}

/** What the medicines button at the top of the first screen says. A tap on it reopens the questions. */
export function profileChip(profile: Profile): string {
  const chosen = listed(profile);
  if (chosen.length === 0) return profile.meds.includes("oth") ? "Food safety only" : "Add medicines";
  if (chosen.length === 1) return chosen[0].name;
  return `${chosen.length} medicines`;
}

/** The line above the results: what this result was checked against. */
export function checkedFor(profile: Profile, n: { names: number; dishes: number; sources: number; team: number }): string {
  const meds = listed(profile).map((m) => m.name);
  // What was looked for, and where it comes from. A count of rules undersells it: one rule can stand for dozens of foods.
  const looked = `${n.names} food and ingredient names and ${n.dishes} dishes and drinks, from ${n.sources} sources.`;
  const team = n.team ? ` Plus ${n.team} ${n.team === 1 ? "item" : "items"} from your care team's list.` : "";
  return (meds.length ? `Checked for ${meds.join(", ")}: ` : "No listed medication selected, so medication rules are off. Checked ") + looked + team;
}
