import { expect, test } from "vitest";
import { activeRules, checkItem, parseMenu } from "@/lib/rules/engine";
import { MEDS, RULES, SRC } from "@/lib/rules/data";
import { loadProfile, saveProfile } from "@/lib/storage";
import type { MedId, Mode } from "@/lib/rules/types";

/* Rules that rest on the FDA labels read in the medication label review. */
const flags = (meds: MedId[], name: string, text: string, mode: Mode = "product") => {
  const prof = { meds, team: "" };
  return checkItem({ name, text }, activeRules(prof), prof, mode).flags;
};
const ids = (meds: MedId[], name: string, text: string) => flags(meds, name, text).map(f => f.rule.id);
const sources = (meds: MedId[], name: string, text: string) => flags(meds, name, text)[0].sources.map(s => s.short);
const menu = (meds: MedId[], line: string) => {
  const prof = { meds, team: "" };
  return checkItem(parseMenu(line)[0], activeRules(prof), prof, "menu").flags.map(f => [f.rule.id, f.level]);
};

test("grapefruit and St. John's wort cite each drug's FDA label beside the hospital sheets", () => {
  // The label comes first, then FDA's own page on grapefruit, then the hospital and foundation pages.
  const after = ["FDA on grapefruit and medicines", "Texas Children's transplant sheet"];
  const rest = ["National Kidney Foundation", "UChicago Medicine"];
  expect(sources(["tac"], "Juice", "grapefruit juice")).toEqual(["FDA label for tacrolimus", ...after, "UW Medicine transplant manual", ...rest]);
  expect(sources(["cyc"], "Juice", "grapefruit juice")).toEqual(["FDA label for cyclosporine", ...after, ...rest]);
  expect(sources(["sir"], "Juice", "grapefruit juice")).toEqual(["FDA label for sirolimus", ...after, ...rest]);
  expect(sources(["cyc"], "Capsules", "St. John's wort")).toContain("FDA label for cyclosporine");
});
test("Schisandra has its own flag, backed by the tacrolimus label", () => {
  const f = flags(["tac"], "Adaptogen blend", "Schizandra berry extract, wuweizi");
  expect(f.map(x => x.rule.id)).toEqual(["schisandra"]);
  expect(f[0].level).toBe("avoid");
  expect(f[0].sources.map(s => s.short)).toEqual(["Texas Children's transplant sheet", "FDA label for tacrolimus"]);
  expect(ids(["sir"], "Blend", "Schisandra, ginseng")).toEqual(["schisandra", "herbal"]);
});
test("CBD is flagged for sirolimus and everolimus from their own labels, and not for cyclosporine", () => {
  expect(sources(["sir"], "CBD oil", "cannabidiol")).toEqual(["FDA label for sirolimus"]);
  expect(sources(["evr"], "CBD oil", "cannabidiol")).toEqual(["FDA label for everolimus"]);
  expect(flags(["evr"], "CBD oil", "cannabidiol")[0].why).toContain("everolimus");
  expect(ids(["cyc"], "CBD oil", "cannabidiol")).toEqual([]);
});
test("potassium chloride is a check for cyclosporine, sourced to its label", () => {
  const f = flags(["cyc"], "Lite salt", "Salt, potassium chloride");
  expect(f.map(x => [x.rule.id, x.level])).toEqual([["potassium_chloride_cyc", "check"]]);
  expect(f[0].sources.map(s => s.short)).toEqual(["FDA label for cyclosporine", "FDA guidance on the name potassium salt"]);
  expect(ids(["tac"], "Lite salt", "Salt, potassium chloride")).toEqual(["potassium_chloride"]);
});
test("orlistat is an avoid for cyclosporine only", () => {
  expect(flags(["cyc"], "alli weight loss aid", "Orlistat 60 mg").map(x => [x.rule.id, x.level])).toEqual([["orlistat", "avoid"]]);
  expect(ids(["tac"], "alli weight loss aid", "Orlistat 60 mg")).toEqual([]);
});
test("alcoholic drinks are an avoid on extended-release tacrolimus", () => {
  for (const line of ["House Margarita", "IPA - draft beer", "Glass of red wine", "Old Fashioned - bourbon, bitters", "Hard seltzer", "Vodka soda", "Pale ale", "Gin & tonic"])
    expect(menu(["tacxr"], line), line).toContainEqual(["alcohol_xr", "avoid"]);
  expect(flags(["tacxr"], "Lager", "Water, barley malt, hops. 5% alc/vol")[0].sources.map(s => s.short)).toEqual(["FDA label for Envarsus XR", "FDA label for Astagraf XL"]);
});
test("foods that only carry an alcohol word are not flagged as drinks", () => {
  for (const line of ["Salad - red wine vinegar, olive oil", "Ginger beer", "Root beer float", "Ice cream - bourbon vanilla", "Non-alcoholic beer", "Alcohol-free wine", "Penne alla vodka sauce", "Beer battered cod", "Rum raisin ice cream", "Margarita pizza", "Protein bar - sugar alcohol, whey", "Ginger ale", "Coq au vin - chicken braised in red wine", "Kombucha - contains less than 0.5% alcohol by volume", "Short rib - simmered in stout"])
    expect(menu(["tacxr"], line).filter(f => String(f[0]).startsWith("alcohol")), line).toEqual([]);
});
test("immediate-release tacrolimus gets no alcohol flag, and the extended-release choice keeps the tacrolimus rules", () => {
  expect(menu(["tac"], "House Margarita")).toEqual([]);
  expect(ids(["tacxr"], "Juice", "grapefruit juice")).toEqual(["grapefruit"]);
  expect(sources(["tacxr"], "Juice", "grapefruit juice")).toContain("FDA label for tacrolimus");
  expect(flags(["tacxr"], "Juice", "grapefruit juice")[0].why).toContain("tacrolimus");
  expect(ids(["tacxr"], "Soup", "potassium salt")).toEqual(["potassium_chloride"]);
});
test("methotrexate, upadacitinib and TNF blockers are no longer offered, and no rule or source is left for them", () => {
  expect(MEDS.map(m => m.id)).toEqual(["tac", "tacxr", "cyc", "sir", "evr", "myc", "oth"]);
  expect(RULES.some(r => r.id === "alcohol_mtx")).toBe(false);
  for (const k of ["mtxLabel", "upaLabel", "tnf"]) expect(Object.keys(SRC), k).not.toContain(k);
  for (const r of RULES) for (const k of r.src) expect(Object.keys(SRC), r.id).toContain(k);
});
test("everolimus gets grapefruit from its label, without a second card beside tacrolimus", () => {
  expect(flags(["evr"], "Juice", "grapefruit juice").map(x => [x.rule.id, x.level])).toEqual([["grapefruit_label", "avoid"]]);
  expect(sources(["evr"], "Juice", "grapefruit juice")).toEqual(["FDA label for everolimus", "FDA on grapefruit and medicines"]);
  expect(sources(["evr"], "Agua de toronja", "")).toEqual(["FDA label for everolimus", "FDA on grapefruit and medicines"]);
  expect(ids(["tac", "evr"], "Juice", "grapefruit juice")).toEqual(["grapefruit"]);
});
test("everolimus gets St. John's wort as a check", () => {
  expect(flags(["evr"], "Mood capsules", "Hypericum perforatum").map(x => [x.rule.id, x.level])).toEqual([["sjw_label", "check"]]);
  expect(ids(["tac", "evr"], "Mood capsules", "Hypericum perforatum")).toEqual(["sjw"]);
});
test("mycophenolate gets magnesium and aluminum antacids as a check", () => {
  const f = flags(["myc"], "Antacid liquid", "Aluminum hydroxide 400 mg, magnesium hydroxide 400 mg, simethicone");
  expect(f.map(x => [x.rule.id, x.level])).toEqual([["antacid", "check"]]);
  expect(f[0].why).toContain("2 hours");
  // Myfortic is the same drug in another form. Its label gives no number of hours, and the card must not lend it CellCept's.
  expect(f[0].why).toContain("Myfortic");
  expect(f[0].why).toMatch(/CellCept[^.]*2 hours/);
  expect(f[0].why).toMatch(/Myfortic[^.]*doesn't give a number of hours/);
  expect(f[0].sources.map(s => s.short)).toEqual(["FDA label for CellCept", "FDA label for Myfortic"]);
  expect(ids(["myc"], "Magnesium supplement", "Magnesium citrate, magnesium oxide")).toEqual([]);
});
test("the CellCept link goes to the maker's current label, which is where the 2 hours is", () => {
  // The first link was a 2017 copy of the Medication Guide that says only not to take them together.
  expect(SRC.mycLabel.url).toContain("37241e87-4af4-4dc3-a1aa-ea6f20d8dc40");
  expect(SRC.myfLabel.url).toContain("eed26501-890d-4ff6-88e7-6dbea4726e53");
});
test("Myfortic is found under mycophenolate, whichever name is on the bottle", () => {
  const myc = MEDS.find(m => m.id === "myc")!;
  expect(myc.name).toBe("Mycophenolate");
  expect(myc.alias).toEqual(expect.arrayContaining(["cellcept", "myfortic", "mycophenolic acid"]));
});

/* Rules that rest on published studies, read on PubMed on 28 December 2026. */
test("berberine is ask-your-team for the three drugs broken down the same way, and says which one was tested", () => {
  for (const med of ["tac", "cyc", "sir"] as MedId[]) {
    const f = flags([med], "Berberine 500 mg capsules", "Berberine HCl (Berberis aristata root extract)");
    expect(f.map(x => [x.rule.sameAs || x.rule.id, x.level, x.rule.handout]), med).toEqual([["berberine", "check", true]]);
  }
  const why = (med: MedId) => flags([med], "Berberine", "berberine")[0].why;
  expect(why("cyc")).toMatch(/104 kidney transplant patients/);
  expect(why("tac")).toMatch(/cyclosporine/);
  expect(why("tac")).toMatch(/a trial hasn't tested the two together/);
  expect(sources(["cyc"], "Berberine", "berberine")).toEqual(["Cyclosporine and berberine trial", "Berberine and medicines review"]);
  expect(sources(["tac"], "Berberine", "berberine")).toEqual(["Cyclosporine and berberine trial", "Tacrolimus and berberine case report", "Berberine and medicines review"]);
  expect(sources(["sir"], "Berberine", "berberine")).not.toContain("Tacrolimus and berberine case report");
  expect(ids(["myc"], "Berberine", "berberine")).toEqual([]);
  expect(ids(["tac", "cyc"], "Berberine", "berberine").length).toBeLessThanOrEqual(2);
});
test("the plants berberine comes from count as supplements, and barberries in rice don't", () => {
  for (const text of ["Coptis chinensis root", "Barberry root bark", "Oregon grape root", "Berberis vulgaris extract"]) expect(ids(["cyc"], "Herbal capsules", text), text).toEqual(["berberine_cyc"]);
  expect(menu(["cyc"], "Zereshk polo - saffron rice with barberries and chicken").map(([id]) => id)).not.toContain("berberine_cyc");
});
test("pomelo is flagged for cyclosporine from a study, with the words of that study", () => {
  const f = flags(["cyc"], "Fruit cup", "pomelo, pineapple");
  expect(f.map(x => [x.rule.sameAs || x.rule.id, x.level])).toEqual([["pomelo", "check"]]);
  expect(f[0].why).toMatch(/12 healthy volunteers/);
  expect(f[0].why).not.toContain("UCLA");
  expect(f[0].sources.map(s => s.short)).toEqual(["Cyclosporine and pomelo study", "FDA on grapefruit and medicines"]);
  expect(sources(["tac"], "Fruit cup", "pomelo")).toContain("Tacrolimus and pomelo case report");
  expect(ids(["sir"], "Fruit cup", "pomelo")).toEqual([]);
});
test("the CBD card for tacrolimus says how big the effect was, and at what dose", () => {
  const f = flags(["tac"], "CBD oil", "cannabidiol")[0];
  expect(f.level).toBe("check");
  expect(f.why).toMatch(/tripled/);
  expect(f.why).toMatch(/high, prescription-size dose/);
  expect(f.why).toMatch(/Don't start it/);
  expect(f.sources.map(s => s.short)).toEqual(["FDA label for tacrolimus", "Tacrolimus and CBD study"]);
  // The study was of tacrolimus alone, so nobody else is told its result.
  expect(flags(["sir"], "CBD oil", "cannabidiol")[0].why).not.toMatch(/tripled/);
  expect(ids(["tac", "sir"], "CBD oil", "cannabidiol")).toEqual(["cbd"]);
});
test("every study a card cites opens on PubMed", () => {
  for (const [k, s] of Object.entries(SRC)) if (/PubMed/.test(s.name)) expect(s.url, k).toMatch(/^https:\/\/pubmed\.ncbi\.nlm\.nih\.gov\/\d+\/?$/);
});
test("every medication a rule names can be chosen and saved", () => {
  const known = MEDS.map(m => m.id);
  for (const r of RULES) for (const m of [...(r.meds || []), ...(r.unless || [])]) expect(known, r.id).toContain(m);
  const g = globalThis as unknown as { localStorage?: unknown };
  const data = new Map<string, string>();
  g.localStorage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
  saveProfile({ meds: known, team: "" });
  expect(loadProfile().meds.slice().sort()).toEqual(known.slice().sort());
  delete g.localStorage;
  expect(known).toEqual(expect.arrayContaining(["tacxr", "evr", "myc"]));
});
