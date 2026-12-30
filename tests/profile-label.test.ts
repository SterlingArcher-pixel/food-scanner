import { expect, test } from "vitest";
import { checkedFor, profileChip } from "@/lib/profile-label";

test("with no medication chosen, the medicines button invites adding one", () => {
  expect(profileChip({ meds: [], team: "" })).toBe("Add medicines");
});
test("with one medication chosen, the medicines button names it", () => {
  expect(profileChip({ meds: ["tac"], team: "" })).toBe("Tacrolimus");
});
test("with several medications chosen, the medicines button gives the count", () => {
  expect(profileChip({ meds: ["tac", "myc"], team: "" })).toBe("2 medicines");
});
test("a care-team list alone doesn't change the chip", () => {
  expect(profileChip({ meds: [], team: "raw sprouts" })).toBe("Add medicines");
});

test("'something else, or none' is not counted or named as a medication on the medicines button", () => {
  expect(profileChip({ meds: ["oth"], team: "" })).toBe("Food safety only");
  expect(profileChip({ meds: ["tac", "oth"], team: "" })).toBe("Tacrolimus");
  expect(profileChip({ meds: ["tac", "myc", "oth"], team: "" })).toBe("2 medicines");
});

test("the line above the results says what was looked for and how many sources stand behind it, not a count of rules", () => {
  expect(checkedFor({ meds: ["tac", "myc"], team: "" }, { names: 320, dishes: 150, sources: 16, team: 0 })).toBe(
    "Checked for Tacrolimus, Mycophenolate: 320 food and ingredient names and 150 dishes and drinks, from 16 sources.",
  );
  expect(checkedFor({ meds: ["tac", "oth"], team: "x" }, { names: 318, dishes: 150, sources: 15, team: 1 })).toBe(
    "Checked for Tacrolimus: 318 food and ingredient names and 150 dishes and drinks, from 15 sources. Plus 1 item from your care team's list.",
  );
  expect(checkedFor({ meds: ["tac"], team: "x, y" }, { names: 318, dishes: 150, sources: 15, team: 2 })).toContain("Plus 2 items from your care team's list.");
});
test("with no listed medication, the line says medication rules are off and never names 'something else' as a medication", () => {
  for (const meds of [[], ["oth"]] as const) {
    expect(checkedFor({ meds: [...meds], team: "" }, { names: 210, dishes: 100, sources: 7, team: 0 })).toBe(
      "No listed medication selected, so medication rules are off. Checked 210 food and ingredient names and 100 dishes and drinks, from 7 sources.",
    );
  }
});
test("a care-team list is never shown as zero items", () => {
  expect(checkedFor({ meds: ["tac"], team: "" }, { names: 318, dishes: 150, sources: 15, team: 0 })).not.toContain("care team");
});
