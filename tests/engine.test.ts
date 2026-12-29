import { expect, test } from "vitest";
import { activeRules, builtInConcepts, checkItem, parseMenu } from "@/lib/rules/engine";
import { RULES, SRC } from "@/lib/rules/data";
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
test("with a medication that isn't listed, medication flags stay off and food-safety flags stay on", () => {
  const other: Profile = {meds:["oth"], team:""};
  expect(run({name:"Sunrise Citrus Blend juice", text:"grapefruit juice"}, other).verdict).toBe("none");
  const f = run({name:"Oven Roasted Deli Turkey slices", text:"Turkey breast. Fully cooked. Keep refrigerated."}, other).flags[0];
  expect(f.rule.id).toBe("deli_meat"); expect(f.level).toBe("check");
  expect(f.labelNote).toContain("Fully cooked");
});
test("Avoid on a medication flag always rests on an FDA label, never on a hospital handout or a study alone", () => {
  const label = (id: string) => /Label$/.test(id);
  for (const r of RULES.filter(r => r.kind === "drug")) {
    if (r.action === "avoid") expect(r.src.some(label), r.id).toBe(true);
    if (r.handout) {
      expect(r.action, r.id).toBe("check");
      expect(r.src.some(label), r.id).toBe(false);
    }
  }
  expect(RULES.filter(r => r.handout).map(r => r.id).sort()).toEqual(
    ["berberine","berberine_cyc","clementine","ginger","herbal","herbal_nkf","listed_juice","pomegranate","pomelo","pomelo_cyc","seville","starfruit","turmeric"]);
});
test("a handout-only flag shows as a check and tells the reader to ask their team", () => {
  const r = run({name:"Juice", text:"pomegranate juice"});
  expect(r.verdict).toBe("check");
  expect([r.flags[0].rule.id, r.flags[0].level]).toEqual(["pomegranate","check"]);
  expect(r.flags[0].why).toContain("hospital handouts");
  expect(r.flags[0].why).toContain("ask your team");
  for (const text of ["star fruit", "seville orange", "noni juice", "ginseng root"]) {
    expect(run({name:"Item", text}).flags[0].level, text).toBe("check");
  }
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
  // The drug's own label is named first, because a card shows its first three sources.
  expect(r.flags[0].sources.map(s => s.short)).toEqual(["FDA label for sirolimus", "Texas Children's transplant sheet", "National Kidney Foundation"]);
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
test("medication fruit flags warn against assuming a swap and name no safer choice", () => {
  const f = run({name:"Citrus cup", text:"grapefruit, pomegranate seeds, star fruit, seville orange marmalade"}).flags;
  expect(f.map(x => x.rule.id).sort()).toEqual(["grapefruit","pomegranate","seville","starfruit"]);
  for (const x of f) {
    expect(x.safer).toBe("");
    expect(x.swapNote).toContain("other oranges");
    expect(x.swapNote).toContain("names no fruit");
    expect(x.swapNote).toContain("transplant pharmacist");
  }
});
test("St. John's wort flag warns against swapping in another herbal", () => {
  const f = run({name:"Mood support capsules", text:"St. John's wort extract"}).flags[0];
  expect(f.rule.id).toBe("sjw");
  expect(f.swapNote).toContain("another herbal");
  expect(f.swapNote).toContain("pharmacist");
});
test("swap cautions exist only where the cited hospital sheet backs them", () => {
  const withNote = RULES.filter(r => r.swapNote);
  expect(withNote.map(r => r.id).sort()).toEqual(["grapefruit","pomegranate","seville","sjw","starfruit"]);
  for (const r of withNote) expect(r.src).toContain("tch");
  // The sources name no food that is OK in place of a medication-rule food.
  expect(RULES.filter(r => r.kind === "drug" && r.safer)).toEqual([]);
});
test("food-safety flags keep their safer choice and get no swap caution", () => {
  const f = run({name:"Oven Roasted Deli Turkey slices", text:"Turkey breast."}).flags[0];
  expect(f.safer).toContain("steaming hot");
  expect(f.swapNote).toBe("");
});

/* Rules and names added after the label and hospital-sheet review. */
const ids = (name: string, text: string, prof: Profile = tac) => run({name, text}, prof).flags.map(f => f.rule.id);
const menuIds = (line: string) => run(parseMenu(line)[0], tac, "menu").flags.map(f => [f.rule.id, f.level]);

test("CBD is a check flag for tacrolimus, sourced to the FDA label", () => {
  const f = run({name:"Calm gummies", text:"Organic cane sugar, full spectrum hemp extract, cannabidiol (CBD) 25 mg"}).flags;
  expect(f.map(x => x.rule.id)).toEqual(["cbd"]);
  expect(f[0].level).toBe("check");
  expect(f[0].sources.map(s => s.short)).toEqual(["FDA label for tacrolimus", "Tacrolimus and CBD study"]);
  expect(f[0].why).toContain("blood");
});
test("hemp seeds and hemp seed oil are not CBD", () => {
  expect(ids("Granola", "Oats, hemp seeds, hemp seed oil, hemp hearts")).toEqual([]);
});
test("potassium chloride under either name is a check flag for tacrolimus", () => {
  for (const text of ["Water, sea salt, potassium chloride, yeast extract", "Chicken broth, potassium salt, natural flavor"]) {
    const f = run({name:"Low sodium chicken soup", text}).flags;
    expect(f.map(x => x.rule.id)).toEqual(["potassium_chloride"]);
    expect(f[0].level).toBe("check");
    expect(f[0].sources.map(s => s.short)).toEqual(["UCLA Health kidney program", "FDA guidance on the name potassium salt"]);
  }
});
test("other potassium additives are not flagged", () => {
  expect(ids("Dried apricots", "Apricots, potassium sorbate (preservative)")).toEqual([]);
});
test("clementines, tangerines and mandarin oranges are a check flag for all three transplant medications", () => {
  for (const med of ["tac", "cyc", "sir"] as const) {
    const f = run({name:"Citrus snack cup", text:"Mandarin oranges, water, tangerine juice, clementines"}, {meds:[med], team:""}).flags;
    expect(f.map(x => x.rule.id)).toEqual(["clementine"]);
    expect(f[0].level).toBe("check");
    expect(f[0].sources.map(s => s.short)).toContain("Texas Children's transplant sheet");
  }
  expect(ids("Cuties", "")).toEqual(["clementine"]);
});
test("plain oranges and Mandarin-style dishes are not flagged", () => {
  expect(ids("Orange juice", "Orange juice from concentrate")).toEqual([]);
  expect(menuIds("Mandarin Chicken - crispy chicken, scallion")).toEqual([]);
});
test("juices named on the Texas Children's sheet are flagged; the fruit as a food is not", () => {
  const f = run({name:"Superfruit blend", text:"Noni juice, black raspberry juice concentrate, wild grape juice, black mulberry juice"}).flags;
  expect(f.map(x => x.rule.id)).toEqual(["listed_juice"]);
  expect(f[0].level).toBe("check"); // a hospital handout alone, so it shows as Ask your team
  expect(ids("Black raspberry yogurt", "Milk, black raspberries, sugar")).toEqual([]);
});
test("Latin, Spanish and French names reach the same rules", () => {
  expect(ids("Agua de toronja", "")).toEqual(["grapefruit"]);
  expect(ids("Pamplemousse sparkling water", "Carbonated water, natural flavor")).toEqual(["grapefruit"]);
  expect(ids("Weight support", "Citrus paradisi seed extract")).toEqual(["grapefruit"]);
  expect(ids("Antioxidant capsules", "Punica granatum fruit extract")).toEqual(["pomegranate"]);
  expect(ids("Diet aid", "Citrus aurantium peel extract")).toEqual(["seville"]);
  expect(ids("Roast duck", "Duck, sauce bigarade")).toEqual(["seville"]);
  expect(ids("Mojo marinade", "Naranja agria, onion, oregano")).toEqual(["seville"]);
  expect(ids("Fruit powder", "Averrhoa carambola")).toEqual(["starfruit"]);
  expect(ids("Fruit powder", "Citrus maxima peel, shaddock")).toEqual(["pomelo"]);
  expect(ids("Joint capsules", "Curcuma longa root extract, Zingiber officinale root")).toEqual(["turmeric", "ginger"]);
  expect(ids("Herbal blend", "Hydrastis canadensis root, Actaea racemosa, Cimicifuga, Trifolium pratense, Glycyrrhiza glabra root, Monascus purpureus, Valeriana officinalis, Matricaria chamomilla, Chamaemelum nobile, Panax quinquefolius, Camellia sinensis leaf extract")).toEqual(["herbal"]);
});
test("each Latin name alone is enough for the herbal flag", () => {
  for (const t of ["Hydrastis canadensis", "Actaea racemosa", "Cimicifuga racemosa", "Trifolium pratense", "Glycyrrhiza glabra", "Monascus purpureus", "Valeriana officinalis", "Matricaria recutita", "Chamaemelum nobile", "Panax quinquefolius", "Camellia sinensis extract"])
    expect(ids("Capsules", t), t).toEqual(["herbal"]);
});
test("brewed tea is not the extract", () => {
  expect(ids("Green tea", "Brewed green tea (Camellia sinensis), water")).toEqual([]);
});
test("raw-milk wording in French or Spanish counts as unpasteurized", () => {
  const r = run({name:"Camembert de Normandie", text:"Lait cru de vache, sel, pr\u00e9sure"});
  expect(r.flags.map(f => f.rule.id)).toContain("unpasteurized");
  expect(r.statements).toContain("Unpasteurized or raw");
  expect(ids("Queso de cabra", "Leche cruda de cabra, sal")).toContain("unpasteurized");
});
test("raw fish and raw meat dishes are recognized by name", () => {
  expect(menuIds("Aguachile - shrimp, lime, serrano")).toEqual([["raw_fish", "avoid"]]);
  expect(menuIds("Tiradito de pescado")).toEqual([["raw_fish", "avoid"]]);
  expect(menuIds("Kinilaw")).toEqual([["raw_fish", "avoid"]]);
  expect(menuIds("Kibbeh Nayyeh")).toEqual([["raw_meat", "avoid"]]);
  expect(menuIds("Yukhoe")).toEqual([["raw_meat", "avoid"]]);
  expect(menuIds("Kitfo - minced beef, mitmita")).toEqual([["raw_meat", "ask"]]);
});
test("every rule's sources exist, and no medication rule is left without one", () => {
  for (const r of RULES) {
    expect(r.src.length, r.id).toBeGreaterThan(0);
    for (const k of r.src) expect(SRC[k], r.id + " cites " + k).toBeTruthy();
  }
});

test("a food the reader's own care team listed gets one Avoid card, not a second card telling them to ask that team", () => {
  const listed: Profile = { meds: ["tac"], team: "Pomegranate" };
  const f = run({ name: "Juice blend", text: "Water, pomegranate juice, sugar" }, listed).flags;
  expect(f.map((x) => x.rule.id)).toEqual(["team:pomegranate"]);
  expect(f[0].level).toBe("avoid");
});
test("a care-team entry for a different food leaves the handout flag in place", () => {
  const listed: Profile = { meds: ["tac"], team: "Raw sprouts" };
  const f = run({ name: "Juice blend", text: "Water, pomegranate juice, sugar" }, listed).flags;
  expect(f.map((x) => x.rule.id)).toEqual(["pomegranate"]);
});
test("a care-team entry never hides a flag an FDA label is behind", () => {
  const listed: Profile = { meds: ["tac"], team: "Grapefruit" };
  const ids = run({ name: "Juice", text: "Grapefruit juice" }, listed).flags.map((x) => x.rule.id);
  expect(ids).toContain("team:grapefruit");
  expect(ids.some((id) => !id.startsWith("team:"))).toBe(true);
});

test("the vocabulary sent to Claude names each food once, even where two rules cover it", () => {
  const ids = builtInConcepts().map((c) => c.id);
  expect(ids).toContain("grapefruit");
  expect(ids).not.toContain("grapefruit_label");
  expect(ids).not.toContain("sjw_label");
  expect(ids).not.toContain("potassium_chloride_cyc");
  expect(new Set(builtInConcepts().map((c) => c.ai)).size).toBe(ids.length);
});
