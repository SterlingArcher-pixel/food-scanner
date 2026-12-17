import { expect, test } from "vitest";
import { activeRules, builtInConcepts, checkItem, parseMenu } from "@/lib/rules/engine";
import type { Item, Mode, Profile } from "@/lib/rules/types";

const tac: Profile = { meds: ["tac"], team: "kombucha" };
const run = (item: Item, prof: Profile = tac, mode: Mode = "product") =>
  checkItem(item, activeRules(prof), prof, mode);

test("juice blend: grapefruit and pomegranate confirmed from the label", () => {
  const r = run({name:"Sunrise Citrus Blend juice", text:"Filtered water, orange juice concentrate, grapefruit juice concentrate, pomegranate juice concentrate. Pasteurized."});
  expect(r.verdict).toBe("avoid");
  expect(r.flags.map(f => f.rule.id)).toEqual(["grapefruit","pomegranate"]);
  expect(r.flags[0].evidence).toBe("label");
  expect(r.flags[0].matched).toBe("grapefruit juice concentrate");
  expect(r.statements).toEqual(["Pasteurized"]);
});
test("TNF profile: no medication flags, Listeria note on deli meat", () => {
  const tnf: Profile = {meds:["tnf"], team:""};
  expect(run({name:"Sunrise Citrus Blend juice", text:"grapefruit juice"}, tnf).verdict).toBe("none");
  const f = run({name:"Oven Roasted Deli Turkey slices", text:"Turkey breast. Fully cooked. Keep refrigerated."}, tnf).flags[0];
  expect(f.rule.id).toBe("deli_meat"); expect(f.level).toBe("check");
  expect(f.extra).toContain("Listeria"); expect(f.labelNote).toContain("Fully cooked");
});
test("word boundaries and negation", () => {
  const m = (line: string) => run(parseMenu(line)[0], tac, "menu").flags.map(f => f.rule.id);
  expect(m("Roasted Brussels Sprouts - bacon")).toEqual([]);
  expect(m("Garden Salad - no sprouts, grapefruit-free vinaigrette")).toEqual([]);
  expect(m("Sprouted Wheat Toast")).toEqual([]);
  expect(m("Watermelon Feta Salad")).toEqual(["melon"]);
});
test("label statements change the reading", () => {
  expect(run({name:"Canned Smoked Trout", text:"Trout, salt. Refrigerate after opening."}).flags[0].level).toBe("check");
  expect(run({name:"Country Pate", text:"Pork liver. Keep refrigerated."}).flags[0].level).toBe("avoid");
  const dough = run({name:"Spoonable Cookie Dough", text:"Heat-treated flour, sugar. Safe to eat raw."});
  expect(dough.flags).toEqual([]); expect(dough.notes).toHaveLength(1);
});
test("menu guesses show as Ask", () => {
  const m = (line: string) => run(parseMenu(line)[0], tac, "menu").flags.map(f => [f.rule.id, f.level, f.evidence]);
  expect(m("Paloma - tequila, lime, soda")).toEqual([["grapefruit","ask","typical"]]);
  expect(m("Fried Oysters")).toEqual([]);
  expect(m("Oysters - half dozen")).toEqual([["raw_fish","ask","typical"]]);
});
test("supplements", () => {
  const r = run({name:"Sleep Tea", text:"Chamomile flowers, valerian root, St John\u2019s Wort."}, {meds:["sir"], team:""});
  expect(r.flags.map(f => f.rule.id)).toEqual(["sjw","herbal"]);
  expect(r.flags[0].sources.map(s => s.short)).toEqual(["Texas Children's transplant sheet"]);
});
test("care-team terms and AI hints", () => {
  expect(run({name:"Ginger Kombucha", text:"Kombucha culture"}).flags.some(f => f.rule.id === "team:kombucha")).toBe(true);
  const hinted = run({name:"Mystery Dish", text:"", hints:[{concept:"raw_egg", why:"x"},{concept:"bogus", why:"y"}]}, tac, "menu");
  expect(hinted.flags.map(f => [f.rule.id, f.evidence])).toEqual([["raw_egg","ai"]]);
});
test("builtInConcepts ignores the profile", () => {
  expect(builtInConcepts().map(c => c.id)).toContain("grapefruit");
  expect(builtInConcepts().some(c => c.id.startsWith("team:"))).toBe(false);
});
