import { readFileSync } from "node:fs";
import { beforeEach, expect, test, vi } from "vitest";
import { dishKey } from "@/lib/dish-words";
import { activeRules, checkItem } from "@/lib/rules/engine";
import type { Profile } from "@/lib/rules/types";
import { findRecipe, isUsdaFile, type UsdaFile } from "@/lib/usda-recipe";
import { tidy } from "@/scripts/usda-dishes.mjs";

const file = JSON.parse(readFileSync("public/usda-dishes.json", "utf8")) as UsdaFile;
const names = (dish: string, often?: string) => (findRecipe(file, dish)?.foods ?? []).filter((f) => !often || f.often === often).map((f) => f.name);

test("USDA's ingredient names come out in plain words", () => {
  const plain: [string, string[]][] = [
    ["Mirepoix, cooked, as ingredient", ["onion", "carrot", "celery"]],
    ["Beverages, water, tap, drinking", []],
    ["Vegetable oil, NFS", ["vegetable oil"]],
    ["Salt, table", ["salt"]],
    ["Tomatoes, cooked, as ingredient", ["tomato"]],
    ["Tomato products, canned, puree, without salt added", ["tomato puree"]],
    ["Flour, wheat, all-purpose, enriched, bleached", ["flour"]],
    ["Cream, heavy", ["heavy cream"]],
    ["Cream, sour, cultured", ["sour cream"]],
    ["Sugars, granulated", ["sugar"]],
    ["Cheese, cheddar", ["cheddar cheese"]],
    ["Egg, whole, raw, fresh", ["egg"]],
    ["Beef, ground, 80% lean meat / 20% fat, raw", ["ground beef"]],
    ["Pork, cured, bacon, cooked", ["bacon"]],
    ["Spices, pepper, black", ["black pepper"]],
    ["Oil, olive, salad or cooking", ["olive oil"]],
    ["Chicken as ingredient in recipes", ["chicken"]],
  ];
  for (const [usda, want] of plain) expect(tidy(usda), usda).toEqual(want);
});

test("a word that a food-safety rule turns on is never tidied away", () => {
  const kept: [string, string[]][] = [
    ["Mung beans, mature seeds, sprouted, raw", ["bean sprouts"]],
    ["Alfalfa seeds, sprouted, raw", ["alfalfa sprouts"]],
    ["Ham, sliced, pre-packaged, deli meat (96%fat free, water added)", ["deli ham"]],
    ["Roast beef, deli style, prepackaged, sliced", ["deli roast beef"]],
    ["Turkey breast, sliced, prepackaged", ["deli turkey"]],
    ["Frankfurter, beef, unheated", ["hot dog"]],
    ["Frankfurter, meatless", ["veggie dog"]],
    ["Salad dressing, blue or roquefort cheese dressing, commercial, regular", ["blue cheese dressing"]],
    ["Cheese, queso fresco, solid", ["queso fresco"]],
    ["Fish, salmon, chinook, smoked", ["smoked salmon"]],
  ];
  for (const [usda, want] of kept) expect(tidy(usda), usda).toEqual(want);
});

test("a dish has one key whatever order and spelling its words come in, and none when there is too little to go on", () => {
  expect(dishKey("Creamy tomato soup")).toBe(dishKey("Soup, cream of tomato"));
  expect(dishKey("TOMATO SOUPS")).toBe(dishKey("Soup, tomato"));
  expect(dishKey("Chili con carne")).toBe(dishKey("Chili with meat"));
  for (const little of ["Soup", "Chicken", "Salad", "!!", "", "of the"]) expect(dishKey(little), little).toBe("");
});

test("the dishes USDA's live search kept refusing are all in the file", () => {
  for (const dish of ["Beef stew", "Tortilla soup", "Chicken noodle soup", "New England clam chowder", "Clam chowder", "Chili con carne", "Creamy tomato soup", "Tomato soup", "Lasagna", "Pad thai", "Pho"]) {
    expect(names(dish, "usually").length, dish).toBeGreaterThan(1);
  }
  expect(names("Creamy tomato soup", "usually")).toContain("heavy cream");
  expect(names("Clam chowder").join()).toMatch(/clam/);
  expect(names("Chicken noodle soup", "usually").join()).toMatch(/noodle|pasta/);
});

test("raw sprouts stay visible in the noodle dishes they go into", () => {
  expect(names("Pad thai").join() + names("Pho").join()).toContain("bean sprouts");
});

test("a food that is only one of the choices in USDA's name is sometimes in the dish, not usually", () => {
  // USDA has one entry for eggs "with potatoes and/or onions". Asked about eggs with onions, it can't say potatoes are usual.
  expect(names("Scrambled eggs with onions", "usually")).toEqual(expect.arrayContaining(["egg", "onion"]));
  expect(names("Scrambled eggs with onions", "usually")).not.toContain("potato");
  expect(names("Scrambled eggs with onions", "sometimes")).toContain("potato");
  expect(names("Scrambled eggs with potatoes", "sometimes")).toContain("onion");
});

test("a dish keeps the food it is named for", () => {
  expect(names("Lentil soup", "usually")).toContain("lentils");
  expect(names("Tomato soup", "usually")).toContain("tomato");
});

test("USDA's blends are spelled out, so queso fresco isn't hidden inside cheese", () => {
  expect(names("Beef stew", "sometimes")).toEqual(expect.arrayContaining(["potato", "carrot", "onion"]));
  expect(names("Cheese quesadilla", "sometimes")).toContain("queso fresco");
  expect(names("Enchiladas", "sometimes")).toContain("queso fresco");
});

test("one word matches only a dish that goes by that word alone", () => {
  for (const dish of ["Guacamole", "Lasagna", "Falafel", "Minestrone", "Gazpacho", "Pho", "Ceviche", "Flan", "Bibimbap", "Reuben"]) expect(names(dish).length, dish).toBeGreaterThan(1);
  for (const plate of ["Bacon", "Ham", "Shrimp", "Tomato", "French", "Fried", "Sweet", "Onion", "Tuna", "Black", "Flounder", "Zucchini", "White"]) expect(findRecipe(file, plate)?.dish ?? null, plate).toBeNull();
  for (const food of ["Tortilla", "Meatballs"]) expect(findRecipe(file, food)?.dish, food).not.toMatch(/soup/i);
  // What is left of a plain food's recipe is oil and salt, which says nothing.
  expect(findRecipe(file, "Black beans")).toBeNull();
});

test("a dish USDA doesn't have is nothing, never the nearest one", () => {
  for (const dish of ["Avgolemono", "Roasted tomato and fennel soup", "Grandma's surprise", "Soup", "constructor", "__proto__", ""]) {
    expect(findRecipe(file, dish), dish).toBeNull();
  }
});

test("a recipe links to USDA's page, and says how many versions it speaks for when it is more than one", () => {
  const one = findRecipe(file, "Creamy tomato soup")!;
  expect(one.dish).toBe("Soup, cream of tomato");
  expect(one.url).toMatch(/^https:\/\/fdc\.nal\.usda\.gov\/food-details\/\d+\/nutrients$/);
  expect(one.versions).toBeUndefined();
  expect(one.foods.every((f) => f.by === "usda" && !f.late && f.dish === one.dish)).toBe(true);
  const at = file.dishes.findIndex((d) => (d[4] ?? 0) > 1);
  const many = findRecipe(file, Object.keys(file.keys).find((k) => file.keys[k] === at)!)!;
  expect(many.versions).toBeGreaterThan(1);
  expect(many.foods.every((f) => f.dish === undefined)).toBe(true);
});

test("the file holds together: every reference points somewhere, and no ingredient is blank", () => {
  expect(isUsdaFile(file)).toBe(true);
  expect(file.dishes.length).toBeGreaterThan(3000);
  expect(file.ingredients.every((i) => i.trim() === i && i.length > 1 && !/[(),]/.test(i))).toBe(true);
  for (const [, id, usually, sometimes] of file.dishes) {
    expect(id).toBeGreaterThan(0);
    expect([...usually, ...sometimes].every((i) => i >= 0 && i < file.ingredients.length)).toBe(true);
    expect(usually.some((i) => sometimes.includes(i))).toBe(false);
  }
  expect(Object.values(file.keys).every((i) => i >= 0 && i < file.dishes.length)).toBe(true);
  for (const not of [null, 4, [], {}, { ingredients: [] }]) expect(isUsdaFile(not)).toBe(false);
});

test("what USDA says of several versions is worded as most of them, not as one recipe", () => {
  const nobody: Profile = { meds: [], team: "" };
  const from = (dish?: string) =>
    checkItem({ name: "Salad", text: "", usual: [{ name: "blue cheese", often: "usually", late: false, by: "usda", ...(dish ? { dish } : {}) }] }, activeRules(nobody), nobody, "meal").flags[0]?.inferWhy;
  expect(from("Cobb salad")).toBe(`USDA's recipe for "Cobb salad" includes blue cheese.`);
  expect(from()).toBe("Most of USDA's recipes for this dish include blue cheese.");
});

test("USDA leaves the dressing out of a Caesar salad, and the raw egg question still shows", () => {
  const nobody: Profile = { meds: [], team: "" };
  const usual = findRecipe(file, "Caesar salad")!.foods;
  expect(usual.map((f) => f.name).join()).not.toMatch(/egg/);
  expect(checkItem({ name: "Caesar salad", text: "", usual }, activeRules(nobody), nobody, "meal").flags.map((f) => f.rule.id)).toContain("raw_egg");
});

const reply = (body: unknown, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
beforeEach(() => vi.resetModules());

test("the phone loads the file once, and the dish's name is in no request", async () => {
  const { lookupRecipe } = await import("@/lib/recipe-lookup");
  const asked: string[] = [];
  const net = (async (url: string | URL | Request, init?: RequestInit) => {
    asked.push(`${init?.method ?? "GET"} ${String(url)} ${init?.body ?? ""}`.trim());
    return reply(file);
  }) as typeof fetch;
  const both = await Promise.all([lookupRecipe("Beef stew", net), lookupRecipe("Avgolemono", net)]);
  expect(both.map((r) => r.status)).toEqual(["found", "none"]);
  expect((await lookupRecipe("Tortilla soup", net)).status).toBe("found");
  expect(asked).toEqual(["GET /usda-dishes.json"]);
});

test("a file that didn't load reads as an outage, never as no recipe, and the next dish tries again", async () => {
  const { lookupRecipe } = await import("@/lib/recipe-lookup");
  const net = (answer: () => Response | Promise<Response>) => (async () => answer()) as typeof fetch;
  expect(await lookupRecipe("Beef stew", net(() => reply({}, 503)))).toEqual({ status: "down" });
  expect(await lookupRecipe("Beef stew", net(() => reply("<html>Not a recipe file</html>")))).toEqual({ status: "down" });
  expect(await lookupRecipe("Beef stew", net(() => reply({ hello: 1 })))).toEqual({ status: "down" });
  expect(await lookupRecipe("Beef stew", net(() => Promise.reject(new TypeError("offline"))))).toEqual({ status: "down" });
  expect((await lookupRecipe("Beef stew", net(() => reply(file)))).status).toBe("found");
});
