/* Names, dishes and sources added in December 2026. Each one comes from a source read that day or from a standard recipe. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import FlagCard from "@/components/FlagCard";
import { SRC } from "@/lib/rules/data";
import { activeRules, builtInConcepts, checkItem, coverage } from "@/lib/rules/engine";
import type { MedId, Mode, Profile } from "@/lib/rules/types";

const on = (...meds: MedId[]): Profile => ({ meds, team: "" });
const nobody = on();
const tac = on("tac");
const ids = (name: string, text = "", p: Profile = nobody, mode: Mode = "menu") => checkItem({ name, text }, activeRules(p), p, mode).flags.map((f) => f.rule.id);
const flag = (name: string, id: string, p: Profile = nobody, mode: Mode = "menu") => checkItem({ name, text: "" }, activeRules(p), p, mode).flags.find((f) => f.rule.id === id);

test("more cured meats and cold cuts are caught by name", () => {
  for (const n of ["Bresaola and arugula", "Speck pizza", "Jamon serrano", "'Nduja toast", "Saucisson sec", "Capocollo panino", "Olive loaf", "Braunschweiger on rye"]) expect(ids(n), n).toContain("deli_meat");
  // A veal cutlet and an Italian dessert cup are not cold cuts.
  expect(ids("Wiener schnitzel")).not.toContain("deli_meat");
  expect(ids("Coppa di gelato")).not.toContain("deli_meat");
});

test("more meat spreads, and vegetable ones left alone", () => {
  for (const n of ["Pork rillettes", "Chicken liver mousse", "Chopped liver", "Country terrine"]) expect(ids(n), n).toContain("pate");
  for (const n of ["Mushroom pate", "Vegetable terrine", "Chocolate terrine"]) expect(ids(n), n).not.toContain("pate");
});

test("more premade deli salads, from USDA's wording and the deli case", () => {
  for (const n of ["Seafood salad", "Macaroni salad", "Ham salad sandwich", "Crab salad"]) expect(ids(n), n).toContain("deli_salad");
});

test("raw milk in its other spellings, and raw yogurt and juice", () => {
  for (const t of ["raw goat milk", "raw sheep's milk", "raw yogurt", "raw kefir", "latte crudo", "leche bronca", "raw apple cider"]) expect(ids("Product", t, nobody, "product"), t).toContain("unpasteurized");
});

test("blue-veined cheeses by name; pasteurized feta and mozzarella are CDC's safer choices and stay unflagged", () => {
  for (const n of ["Stilton and pear", "Danish blue", "Cambozola", "Blue-veined cheese", "Cabrales"]) expect(ids(n), n).toContain("soft_cheese");
  expect(ids("Greek salad", "feta, cucumber, tomato")).toEqual([]);
  expect(ids("Caprese", "fresh mozzarella, tomato, basil")).toEqual([]);
  expect(ids("Tacos", "requesón, salsa verde")).toContain("queso_fresco");
});

test("more ways an egg is served runny", () => {
  for (const n of ["Eggs over medium", "Soft-cooked egg", "Jammy egg toast", "Onsen egg rice bowl", "Coddled egg"]) expect(ids(n), n).toContain("raw_egg");
});

test("more raw fish and shellfish names", () => {
  for (const n of ["Cebiche mixto", "Seviche", "Poisson cru", "Lomi lomi salmon", "Clams on the half shell", "Oyster shooter", "Hamachi tartare", "Amaebi", "Raw scallop"]) expect(ids(n), n).toContain("raw_fish");
});

test("more refrigerated smoked fish names", () => {
  for (const n of ["Smoked sable", "Smoked sturgeon", "Kippers on toast", "Salmon jerky", "Smoked seafood platter", "Nova Scotia salmon"]) expect(ids(n), n).toContain("smoked_fish");
  // Smoked cheese is not smoked fish.
  expect(ids("Cold smoked gouda")).not.toContain("smoked_fish");
});

test("more raw meat names, in the spellings menus use", () => {
  for (const n of ["Steak tartar", "Veal tartare", "Rare roast beef", "Carne cruda", "Carne apache", "Gored gored", "Cannibal sandwich", "Basashi", "Torisashi"]) expect(ids(n), n).toContain("raw_meat");
  // Cincinnati metts are cooked sausages.
  expect(ids("Grilled metts")).not.toContain("raw_meat");
});

test("raw enoki mushrooms are a new CDC rule, shown as Check with a question", () => {
  const f = flag("Enoki salad", "enoki");
  expect(f?.level).toBe("check");
  expect(f?.ask).toContain("cooked");
  expect(f?.sources.map((s) => s.short)).toEqual(["CDC on preventing Listeria"]);
  expect(builtInConcepts().map((c) => c.id)).toContain("enoki");
});

test("dishes and drinks are caught by their usual recipe, as questions", () => {
  const typical = (n: string, id: string, p: Profile = nobody) => {
    const f = flag(n, id, p);
    expect(f?.evidence, n).toBe("typical");
    expect(f?.level, n).toBe("ask");
  };
  for (const n of ["Spaghetti carbonara", "Pisco sour", "Clover Club", "Ramos gin fizz", "Shakshuka", "Huevos rancheros", "Croque madame", "Tonkotsu ramen", "Sukiyaki", "Zabaglione", "Eggs Florentine", "Bibimbap", "Homemade ice cream"]) typical(n, "raw_egg");
  for (const n of ["Omakase", "Seafood tower", "Tuna steak", "Hamachi roll"]) typical(n, "raw_fish");
  for (const n of ["Whitefish salad", "Philadelphia roll", "Eggs Royale"]) typical(n, "smoked_fish");
  for (const n of ["Beef tataki", "Prime rib", "Sliders", "Patty melt", "Duck breast"]) typical(n, "raw_meat");
  for (const n of ["Cubano", "Reuben", "Chef salad"]) typical(n, "deli_meat");
  typical("Cheese board", "soft_cheese");
  typical("Sopes", "queso_fresco");
  typical("Chilaquiles", "queso_fresco");
  typical("Fruit platter", "melon");
  typical("Green juice", "unpasteurized");
});

test("beef tataki is raw meat, not raw fish; tuna tataki is still raw fish", () => {
  expect(ids("Beef tataki")).not.toContain("raw_fish");
  expect(ids("Tuna tataki")).toContain("raw_fish");
  expect(ids("Tuna tataki")).not.toContain("raw_meat");
});

test("medication rules: more drinks and dishes known by their recipe", () => {
  const typical = (n: string, id: string) => expect(flag(n, id, tac)?.evidence, n).toBe("typical");
  for (const n of ["Hemingway Special", "Papa Doble", "Brown Derby", "Cantarito"]) typical(n, "grapefruit");
  for (const n of ["Mary Pickford", "Monkey Gland", "Jack Rose", "Fesenjan", "Muhammara", "Chiles en nogada"]) typical(n, "pomegranate");
  for (const n of ["Cochinita pibil", "Mojo pork", "Lechon asado"]) typical(n, "seville");
  for (const n of ["Ambrosia salad", "Chinese chicken salad"]) typical(n, "clementine");
  // Turmeric and ginger are guessed only for drinks made mostly of them; curries and mules no longer are (tests/turmeric-dose.test.ts).
  for (const n of ["Turmeric shot", "Golden milk", "Turmeric latte"]) typical(n, "turmeric");
  for (const n of ["Ginger shot", "Fresh ginger juice", "Ginger tea"]) typical(n, "ginger");
  // Someone with no listed medication sees none of these.
  expect(ids("Hemingway Special")).toEqual([]);
  // An apple variety is not a fruit salad, and spiced tea is not a curry.
  expect(ids("Ambrosia apple", "", tac)).not.toContain("clementine");
  expect(ids("Masala chai", "", tac)).not.toContain("turmeric");
});

test("medication rules: more names on labels", () => {
  const label = (t: string, p: Profile) => ids("Product", t, p, "product");
  expect(label("acqua, succo di pompelmo", tac)).toContain("grapefruit");
  expect(label("naranja amarga", tac)).toContain("seville");
  expect(label("satsuma juice", tac)).toContain("clementine");
  expect(label("haldi powder", tac)).toContain("turmeric");
  expect(label("gingerbread spice, jengibre", tac)).toContain("ginger");
  expect(label("omija extract", tac)).toContain("schisandra");
  expect(label("goatweed (Klamath weed) extract", tac)).toContain("sjw");
  expect(label("golden seal root, camomile", tac)).toContain("herbal");
  expect(label("milk of magnesia", on("myc"))).toContain("antacid");
  expect(label("orlistat (alli)", on("cyc"))).toContain("orlistat");
  // Horny goat weed is a different plant.
  expect(label("horny goat weed", tac)).not.toContain("sjw");
});

test("the herbs the National Kidney Foundation lists get their own rule, shown as Ask your team", () => {
  const f = (t: string) => checkItem({ name: "Tea", text: t }, activeRules(tac), tac, "product").flags;
  for (const t of ["feverfew leaf", "dandelion root", "peppermint tea", "dandelion tea"]) {
    const hit = f(t).find((x) => x.rule.id === "herbal_nkf");
    expect(hit?.level, t).toBe("check");
    expect(hit?.rule.handout, t).toBe(true);
    expect(hit?.sources.map((s) => s.short), t).toEqual(["National Kidney Foundation"]);
  }
  // The foundation also lists green tea. The extract already has a rule, and brewed green tea was left unflagged on purpose
  // earlier, so that choice stays with the owner and nothing changes here.
  expect(f("green tea extract").map((x) => x.rule.id)).toEqual(["herbal"]);
  expect(f("brewed green tea, water").map((x) => x.rule.id)).toEqual([]);
  // Peppermint flavor and dandelion greens are not herbal teas.
  expect(f("peppermint oil, sugar").map((x) => x.rule.id)).toEqual([]);
  expect(f("dandelion greens").map((x) => x.rule.id)).toEqual([]);
  expect(checkItem({ name: "Matcha latte", text: "" }, activeRules(tac), tac, "menu").flags.map((x) => x.rule.id)).toEqual([]);
});

test("more drinks count as alcohol for extended-release tacrolimus, and look-alikes don't", () => {
  const xr = on("tacxr");
  for (const n of ["Negroni", "Mojito", "Aperol and soda", "Glass of chardonnay", "Soju", "Limoncello", "Michelada"]) expect(ids(n, "", xr), n).toContain("alcohol_xr");
  for (const n of ["Virgin mojito", "Shrimp cocktail", "Sherry vinegar dressing", "Amaretto cheesecake", "Old fashioned oats", "Spritz cookies"]) expect(ids(n, "", xr), n).not.toContain("alcohol_xr");
});

test("each new source is attached to the rules it names, and only shown to the people it is about", () => {
  const src = (id: string, p: Profile, n: string) => flag(n, id, p)?.sources.map((s) => s.short) || [];
  expect(src("pomegranate", tac, "Pomegranate juice")).toEqual(expect.arrayContaining(["National Kidney Foundation", "UChicago Medicine"]));
  expect(src("seville", tac, "Seville orange tart")).toContain("FDA on grapefruit and medicines");
  expect(src("raw_fish", nobody, "Sashimi")).toEqual(expect.arrayContaining(["CDC safer food choices", "USDA guide for people at risk", "Penn Medicine"]));
  expect(src("raw_egg", nobody, "Raw egg")).toContain("UPMC Children's Hospital of Pittsburgh");
  // NIH's page names cyclosporine, so it is cited for cyclosporine only.
  expect(src("sjw", on("cyc"), "St. John's wort tea")).toContain("NIH on St. John's wort");
  expect(src("sjw", tac, "St. John's wort tea")).not.toContain("NIH on St. John's wort");
  for (const k of ["usda", "cdcEnoki", "fdaGf", "nkf", "uchi", "chp", "penn", "nccih"]) expect(SRC[k]?.url, k).toMatch(/^https:\/\//);
});

test("a card shows its three strongest sources and says how many more there are", () => {
  const f = flag("Sashimi", "raw_fish")!;
  expect(f.sources.length).toBeGreaterThan(3);
  const html = renderToStaticMarkup(createElement(FlagCard, { flag: f }));
  expect(html).toContain("CDC safer food choices");
  expect(html).toContain("USDA guide for people at risk");
  expect(html).toMatch(/and <a href="\/rules">\d more<\/a>/);
  expect(html).not.toContain("Penn Medicine");
});

test("coverage counts what the rules that are on look for, and never counts a care-team entry as a source", () => {
  const all = coverage(activeRules(tac), tac.meds);
  const food = coverage(activeRules(nobody), nobody.meds);
  expect(food.names).toBeGreaterThan(200);
  expect(all.names).toBeGreaterThan(food.names + 80);
  expect(food.dishes).toBeGreaterThan(90);
  expect(all.dishes).toBeGreaterThan(food.dishes + 30);
  expect(food.sources).toBeGreaterThanOrEqual(7);
  expect(all.sources).toBeGreaterThanOrEqual(13);
  expect(all.team).toBe(0);
  const mine: Profile = { meds: ["tac"], team: "papaya, durian" };
  const withTeam = coverage(activeRules(mine), mine.meds);
  expect(withTeam.team).toBe(2);
  expect(withTeam.names).toBe(all.names);
  expect(withTeam.sources).toBe(all.sources);
});

test("a sweep of ordinary menu lines found these look-alikes, and none of them is flagged", () => {
  const all: Profile = { meds: ["tac", "tacxr", "cyc", "sir", "evr", "myc"], team: "" };
  // A name is not a drink, an animal is not a cocktail, and a sauce that was cooked is not a glass of vodka.
  for (const n of ["Paloma's empanadas", "Sherry's meatloaf", "Mead Hall pretzel", "Penne alla vodka"]) expect(ids(n, "", all), n).not.toContain("alcohol_xr");
  for (const n of ["Mule deer chili", "Penicillin-free chicken"]) expect(ids(n, "", all), n).not.toContain("ginger");
  // A burger ordered well done has already answered the question.
  expect(ids("Bacon cheeseburger well done", "", all)).not.toContain("raw_meat");
  expect(ids("Bacon cheeseburger", "", all)).toContain("raw_meat");
});
