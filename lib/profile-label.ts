import { MEDS } from "@/lib/rules/data";
import type { Profile } from "@/lib/rules/types";

/** The medications on the list that this profile names. "Something else, or none of these" is an answer, not a medication. */
function listed(profile: Profile) {
  return MEDS.filter((m) => m.id !== "oth" && profile.meds.includes(m.id));
}

/** The words on the header button that reopens the profile questions. */
export function profileChip(profile: Profile): string {
  const chosen = listed(profile);
  if (chosen.length === 0) return profile.meds.includes("oth") ? "Food safety only" : "Add medications";
  if (chosen.length === 1) return chosen[0].name;
  return `${chosen.length} medications`;
}

/** The line above the results: what this result was checked against. */
export function checkedFor(profile: Profile, n: { drug: number; food: number; team: number }): string {
  const meds = listed(profile).map((m) => m.name);
  return (
    (meds.length
      ? `Checked for ${meds.join(", ")}: ${n.drug} medication and supplement rules, `
      : "No listed medication selected, so medication rules are off. Checked against ") +
    `${n.food} food-safety rules and ${n.team} ${n.team === 1 ? "item" : "items"} from your care team's list.`
  );
}
