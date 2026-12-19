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
  expect(ids(["myc"], "Magnesium supplement", "Magnesium citrate, magnesium oxide")).toEqual([]);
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
