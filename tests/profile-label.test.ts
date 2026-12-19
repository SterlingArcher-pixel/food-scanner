import { expect, test } from "vitest";
import { checkedFor, profileChip } from "@/lib/profile-label";

test("with no medication chosen, the header chip invites adding one", () => {
  expect(profileChip({ meds: [], team: "" })).toBe("Add medications");
});
test("with one medication chosen, the header chip names it", () => {
  expect(profileChip({ meds: ["tac"], team: "" })).toBe("Tacrolimus");
});
test("with several medications chosen, the header chip gives the count", () => {
  expect(profileChip({ meds: ["tac", "myc"], team: "" })).toBe("2 medications");
});
test("a care-team list alone doesn't change the chip", () => {
  expect(profileChip({ meds: [], team: "raw sprouts" })).toBe("Add medications");
});

test("'something else, or none' is not counted or named as a medication on the header chip", () => {
  expect(profileChip({ meds: ["oth"], team: "" })).toBe("Food safety only");
  expect(profileChip({ meds: ["tac", "oth"], team: "" })).toBe("Tacrolimus");
  expect(profileChip({ meds: ["tac", "myc", "oth"], team: "" })).toBe("2 medications");
});

test("the line above the results names the listed medications that were checked for", () => {
  expect(checkedFor({ meds: ["tac", "myc"], team: "" }, { drug: 15, food: 13, team: 0 })).toBe(
    "Checked for Tacrolimus, Mycophenolate mofetil: 15 medication and supplement rules, 13 food-safety rules and 0 items from your care team's list.",
  );
  expect(checkedFor({ meds: ["tac", "oth"], team: "x" }, { drug: 14, food: 13, team: 1 })).toBe(
    "Checked for Tacrolimus: 14 medication and supplement rules, 13 food-safety rules and 1 item from your care team's list.",
  );
});
test("with no listed medication, the line says medication rules are off and never names 'something else' as a medication", () => {
  for (const meds of [[], ["oth"]] as const) {
    expect(checkedFor({ meds: [...meds], team: "" }, { drug: 0, food: 13, team: 0 })).toBe(
      "No listed medication selected, so medication rules are off. Checked against 13 food-safety rules and 0 items from your care team's list.",
    );
  }
});
