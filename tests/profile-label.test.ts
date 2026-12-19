import { expect, test } from "vitest";
import { profileChip } from "@/lib/profile-label";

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
