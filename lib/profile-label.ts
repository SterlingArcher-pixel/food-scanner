import { MEDS } from "@/lib/rules/data";
import type { Profile } from "@/lib/rules/types";

/** The words on the header chip that links to the profile. */
export function profileChip(profile: Profile): string {
  const chosen = MEDS.filter((m) => profile.meds.includes(m.id));
  if (chosen.length === 0) return "Add medications";
  if (chosen.length === 1) return chosen[0].name;
  return `${chosen.length} medications`;
}
