/* Six gaps a review found on 30 December 2026: food that was typed or scanned plainly and came back with nothing, a warning read backwards, a dead source link, a guess about plain salt, and no word about what else is in a photo. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import FlagCard from "@/components/FlagCard";
import { PHOTO_NOTE, PhotoNote } from "@/components/PhotoNote";
import RulesPage from "@/components/RulesPage";
import { normalizeScan } from "@/lib/claude";
import { mealItem, mealReduce, scanToMeal } from "@/lib/meal";
import { SRC, RULES } from "@/lib/rules/data";
import { activeRules, builtInConcepts, checkItem, labelStatements, norm, parseMenu } from "@/lib/rules/engine";
import { tagHits } from "@/lib/rules/off-tags";
import type { Profile } from "@/lib/rules/types";

const none: Profile = { meds: [], team: "" };
const tac: Profile = { meds: ["tac", "myc"], team: "" };
const pack = (name: string, text = "", p = none) => checkItem({ name, text }, activeRules(p), p, "product").flags.map((f) => `${f.rule.id} ${f.level}`);
const menu = (line: string, p = none) => parseMenu(line).flatMap((d) => checkItem(d, activeRules(p), p, "menu").flags.map((f) => `${f.rule.id} ${f.level}`));

describe("packaged lunch meat", () => {
  test.each([
    ["Oscar Mayer Deli Fresh Smoked Turkey Breast", "turkey breast, water, modified cornstarch, less than 2% of vinegar, salt, dextrose"],
    ["Oven roasted turkey breast, thin sliced", "turkey breast, water, salt"],
    ["Honey ham, sliced", "ham cured with water, honey, salt, sodium nitrite"],
    ["Cooked ham", "ham, water, salt, sodium nitrite"],
    ["Seasoned roast beef", "beef, water, salt"],
    ["Rotisserie seasoned chicken breast", "chicken breast, water, dextrose"],
    ["Turkey breast", "turkey breast, turkey broth, contains 2% or less of vinegar, dextrose"],
    ["Turkey and cheese sandwich", "bread, sliced turkey breast, cheddar cheese. Keep refrigerated."],
    ["Ham & Swiss on pretzel roll", "ham, swiss cheese, pretzel roll"],
    ["Italian sub", "roll, provolone"],
    ["Lunch Kit Oven Roasted Uncured Turkey Breast & Cheese", "turkey breast, cheese, crackers"],
    ["Ham and cheddar cracker stackers", "ham, cheddar, crackers"],
  ])("%s is asked about", (name, text) => expect(pack(name, text)).toContain("deli_meat ask"));

  test.each([
    ["Boneless skinless chicken breasts", "chicken breast with rib meat"],
    ["Thin sliced chicken breasts", "chicken breast"],
    ["Turkey breast", "turkey breast"],
    ["Ground turkey", "turkey, rosemary extract"],
    ["Turkey gravy", "turkey broth, turkey, flour"],
    ["Turkey sausage, egg & cheese breakfast sandwich", "english muffin, egg, turkey sausage"],
    ["Chicken breast nuggets", "chicken breast, breading"],
    ["Turkey jerky", "turkey, sugar, soy sauce"],
    ["Teriyaki chicken breast skewers", "chicken breast, sugar, soy sauce"],
    ["Seasoned chicken breast fries", "chicken breast, dextrose, salt"],
    ["Canned chicken breast in water", "chicken breast, water, food starch, salt"],
    ["Turkey Trot cookie decorating kit", "sugar, wheat flour, palm oil"],
    ["Turkey bacon croissant", "turkey bacon, sugar, wheat flour"],
    ["Ham flavored seasoning", "salt, ham flavor"],
    ["Ham hocks", "pork, salt"],
    ["Split pea soup with ham", "water, split peas, ham"],
    ["Honey roasted peanuts", "peanuts, honey"],
    ["Vegan smoked turkey slices", "water, wheat gluten"],
    ["Club crackers", "flour, oil"],
    ["Sandwich bread", "flour, water"],
    ["Turkey burgers", "turkey"],
    ["Country ham", "ham, salt"],
  ])("%s is not", (name, text) => expect(pack(name, text).filter((f) => f.startsWith("deli_meat"))).toEqual([]));

  test("a package that says to cook it is raw meat, whatever its name says", () => {
    expect(pack("Honey turkey breast", "turkey breast, honey, salt, vinegar. Cook thoroughly.")).toEqual([]);
  });

  test("the card says why it asks and gives CDC's safer choice", () => {
    const f = checkItem({ name: "Smoked Turkey Breast", text: "turkey breast, water, salt" }, activeRules(none), none, "product").flags[0];
    const html = renderToStaticMarkup(createElement(FlagCard, { flag: f }));
    expect(html).toContain("sliced deli meat");
    expect(html).toContain("steaming hot");
    expect(html).not.toMatch(/is safe|OK to eat/i);
  });

  test("Open Food Facts files sliced poultry and filled sandwiches under names of their own", () => {
    for (const t of ["en:poultry-hams", "en:cooked-turkey-breast-slices", "en:cooked-chicken-breast-slices", "en:sandwiches-filled-with-cold-cuts"]) expect(tagHits([t])[0]?.concept, t).toBe("deli_meat");
  });
});

describe("a label that says the food was not pasteurized", () => {
  /** The sentence 21 CFR 101.17(g) requires on juice that wasn't treated. */
  const FDA = "WARNING: This product has not been pasteurized and, therefore, may contain harmful bacteria that can cause serious illness in children, the elderly, and persons with weakened immune systems.";
  test("FDA's own sentence raises the flag and never shows the Pasteurized tag", () => {
    const r = checkItem({ name: "Carrot Beet Juice", text: "Carrot, beet. " + FDA }, activeRules(none), none, "product");
    expect(r.flags.map((f) => `${f.rule.id} ${f.level}`)).toEqual(["unpasteurized avoid"]);
    expect(r.statements).toContain("Unpasteurized or raw");
    expect(r.statements).not.toContain("Pasteurized");
    expect(menu("House cider - has not been pasteurized")).toContain("unpasteurized avoid");
  });

  test.each(["not been pasteurized", "Not pasteurised.", "This juice is not yet pasteurized", "never pasteurized", "isn't pasteurized", "hasn't been pasteurized", "jugo sin pasteurizar"])("%s", (t) => {
    const st = labelStatements(norm(t));
    expect(st.past).toBeUndefined();
    expect(st.unpast).toBe(true);
    expect(pack("Apple juice", "apple juice. " + t)).toContain("unpasteurized avoid");
  });

  test("a pasteurized label still reads as one", () => {
    for (const t of ["Pasteurized.", "pasteurized milk, salt, enzymes", "Pasteurized, not ultra-pasteurized", "Not from concentrate. Pasteurized."]) {
      expect(labelStatements(norm(t)), t).toMatchObject({ past: true });
      expect(pack("Milk", t).filter((f) => f.startsWith("unpasteurized")), t).toEqual([]);
    }
    // Neither tag: what was done to it instead isn't said here.
    expect(labelStatements(norm("Cold pressed, not heat pasteurized"))).toEqual({});
  });
});

describe("the words people type", () => {
  test.each([
    ["Runny scrambled eggs", "raw_egg avoid"],
    ["Scrambled eggs, runny", "raw_egg avoid"],
    ["Undercooked eggs", "raw_egg avoid"],
    ["Eggs not cooked through", "raw_egg avoid"],
    ["Soft scrambled eggs", "raw_egg ask"],
    ["Wet scrambled eggs", "raw_egg ask"],
    ["Pink chicken", "raw_meat avoid"],
    ["Chicken, pink inside", "raw_meat avoid"],
    ["Undercooked pork", "raw_meat avoid"],
    ["Chicken liver, pink center", "raw_meat avoid"],
    ["Pink pork tenderloin", "raw_meat ask"],
    ["Calf liver, pink", "raw_meat ask"],
    ["Pork tartare", "raw_meat avoid"],
    ["Blue Points", "raw_fish ask"],
    ["Kumamoto", "raw_fish ask"],
    ["Malpeque, PEI", "raw_fish ask"],
    ["Meat and cheese tray", "deli_meat ask"],
    ["Deli platter", "deli_meat ask"],
    ["Assorted sandwich platter", "deli_meat ask"],
  ])("%s", (line, want) => expect(menu(line)).toContain(want));

  test("the same words count when a food is typed on its own", () => {
    expect(pack("Runny scrambled eggs")).toContain("raw_egg avoid");
    expect(pack("Pink chicken")).toContain("raw_meat avoid");
  });

  test.each([
    "Scrambled eggs, not runny",
    "Scrambled eggs",
    "Hard boiled eggs with runny honey",
    "Eggs with runny brie and toast",
    "Chicken with pink peppercorn sauce",
    "Turkey soup, pink lemonade",
    "Pink Lady apple and pork chop",
    "Grilled chicken with pickled pink onions",
    "Rare breed pork chop",
    "Beet tartare",
    "Blue Point Toasted Lager",
    "Kumamoto wagyu ribeye",
    "Kumamoto ramen",
    "Blue Points Rockefeller, baked",
    "BBQ meat platter",
    "Crab cake sandwich platter",
    "Veggie sandwich platter",
  ])("%s raises none of these", (line) => expect(menu(line).filter((f) => /^(?:raw_egg avoid|raw_meat|raw_fish|deli_meat)/.test(f))).toEqual([]));

  test("a runny egg the photo reader names counts, however it words it", () => {
    const ids = builtInConcepts().map((c) => c.id);
    const s = normalizeScan({ kind: "meal", name: "Eggs and toast", sure: true, usual: [], foods: [{ food: "runny scrambled eggs", sure: true, concept: "" }] }, ids);
    if (s.kind !== "meal") throw new Error("not a meal");
    const m = mealReduce(scanToMeal(s).meal, { type: "yes" });
    expect(checkItem(mealItem(m)!, activeRules(none), none, "meal").flags.map((f) => f.rule.id)).toContain("raw_egg");
  });
});

describe("CDC's Listeria page", () => {
  test("every rule that rests on it links to the page that lists the foods", () => {
    expect(SRC.lis.url).toBe("https://www.cdc.gov/listeria/prevention/index.html");
    expect(RULES.filter((r) => r.src.includes("lis")).map((r) => r.id).sort()).toEqual(["deli_meat", "deli_salad", "enoki", "melon", "pate", "queso_fresco", "smoked_fish", "soft_cheese", "sprouts", "unpasteurized"]);
  });
  test("no two sources are the same page", () => {
    const urls = Object.values(SRC).flatMap((s) => (s.url ? [s.url] : []));
    expect(new Set(urls).size).toBe(urls.length);
  });
});

describe("potassium", () => {
  const ids = builtInConcepts().map((c) => c.id);
  const plate = (usual: unknown[]) => {
    const s = normalizeScan({ kind: "meal", name: "Scrambled eggs with toast", sure: true, foods: [{ food: "scrambled egg", sure: true, concept: "" }], usual }, ids);
    if (s.kind !== "meal") throw new Error("not a meal");
    const m = mealReduce(scanToMeal(s).meal, { type: "yes" });
    return checkItem(mealItem(m)!, activeRules(tac), tac, "meal").flags.map((f) => f.rule.id);
  };
  test("a guess about ordinary salt raises nothing", () => {
    expect(plate([{ food: "salt", often: "usually", when: "before", concept: "potassium_chloride", why: "Salt is usually added while cooking the eggs." }])).not.toContain("potassium_chloride");
    const d = { name: "French fries", text: "", hints: [{ concept: "potassium_chloride", why: "Fries are usually salted." }] };
    expect(checkItem(d, activeRules(tac), tac, "menu").flags).toEqual([]);
  });
  test("a food that names potassium chloride still does", () => {
    expect(plate([{ food: "salt with potassium chloride", often: "usually", when: "before", concept: "potassium_chloride", why: "" }])).toContain("potassium_chloride");
    expect(pack("Lite salt", "salt, potassium chloride", tac)).toContain("potassium_chloride check");
  });
});

describe("what else is in the photo", () => {
  test("the note names what to keep out and still says where the photo goes", () => {
    const html = renderToStaticMarkup(createElement(PhotoNote));
    expect(PHOTO_NOTE).toMatch(/only the food/i);
    for (const w of ["names", "tray cards", "prescription"]) expect(PHOTO_NOTE).toContain(w);
    expect(html).toContain(PHOTO_NOTE);
    expect(html).toContain("outside AI service reads your photos");
    expect(html).toContain("Your medicines stay on this phone");
    expect(html).toContain("Not medical advice");
  });
  test("the rules page says it too", () => {
    expect(renderToStaticMarkup(createElement(RulesPage))).toContain("prescription");
  });
});
