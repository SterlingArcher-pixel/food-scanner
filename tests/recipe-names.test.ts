import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import DishFoods from "@/components/DishFoods";
import { activeRules } from "@/lib/rules/engine";
import { findRecipe, recipeFor, type UsdaFile } from "@/lib/usda-recipe";

/*
 * The photo reader names a dish by the foods it saw, "Eggs Benedict with ham and tomatoes", and USDA files it as "Egg,
 * Benedict". Only 23 of 250 web photos found a recipe. Most of these names are what the reader really answered.
 */
const file = JSON.parse(readFileSync("public/usda-dishes.json", "utf8")) as UsdaFile;
const dish = (name: string) => recipeFor(file, name)?.dish ?? null;

describe("a dish with more in its name than USDA's is found by its main part", () => {
  test.each([
    ["Eggs Benedict with ham and tomatoes", "Egg, Benedict", "with ham and tomatoes"],
    ["Eggs Benedict with ham on potato cake", "Egg, Benedict", "with ham on potato cake"],
    ["Steak tartare with raw egg yolk", "Steak tartare", "with raw egg yolk"],
    ["Ham and cheese sandwich on toasted bread", "Ham sandwich or sub, with cheese, restaurant", "on toasted bread"],
    ["Scrambled eggs with smoked salmon and avocado", "Egg omelet or scrambled egg, NS as to fat", "with smoked salmon and avocado"],
    ["Miso soup with tofu and mushrooms", "Soup, miso or tofu", "with tofu and mushrooms"],
    ["Caesar salad w/ grilled shrimp", "Caesar salad, with romaine, no dressing", "w/ grilled shrimp"],
  ])("%s", (name, usda, rest) => {
    expect(findRecipe(file, name)).toBeNull();
    const r = recipeFor(file, name)!;
    expect(r.dish).toBe(usda);
    expect(r.leftOut).toBe(rest);
    expect(r.foods).toEqual(findRecipe(file, name.slice(0, -rest.length))!.foods);
  });
  test("a recipe under the full name always wins, and leaves nothing out", () => {
    for (const name of ["Burrito with beans and rice", "Mashed potatoes with gravy", "Scrambled eggs with onions", "Caesar salad"]) {
      expect(recipeFor(file, name), name).toEqual(findRecipe(file, name));
      expect(recipeFor(file, name)!.leftOut, name).toBeUndefined();
    }
  });
  test("the longest part USDA knows is the one used", () => {
    expect(dish("Scrambled eggs with onions on toast")).toBe(findRecipe(file, "Scrambled eggs with onions")!.dish);
    expect(recipeFor(file, "Scrambled eggs with onions on toast")!.leftOut).toBe("on toast");
  });
});

describe("a shorter name is not used where it would be a different dish", () => {
  test("a name is never cut at 'and'", () => {
    for (const name of ["Cheese and cured meat slices", "Steak and eggs with roast potatoes and grilled tomato", "Falafel and hummus plate", "Bean and macaroni soup with greens"]) expect(dish(name), name).toBeNull();
  });
  test("another meat, or none, isn't USDA's dish: a chicken burger is not made with ground beef", () => {
    for (const name of [
      "Burger with grilled chicken patty",
      "Burger with falafel patty",
      "Hamburger with veggie patty",
      "Burger with black bean patty",
      "Eggs Benedict with smoked salmon and avocado",
      "Pad thai with shrimp",
      "Pho with tofu",
    ])
      expect(dish(name), name).toBeNull();
  });
  test("but the same meat, or something added to it, still is", () => {
    for (const name of ["Hamburger with lettuce", "Hamburger with bacon", "Hamburger with steak sauce", "Cheeseburger with ground meat patty", "Bibimbap with beef and fried egg", "Cobb salad with chicken and avocado", "Greek salad with grilled chicken", "Tomato soup with chicken"])
      expect(dish(name), name).not.toBeNull();
  });
  test("what is left has to be a dish, not a plain food or a different one", () => {
    // USDA files "Steak" as beef or pork, "Bun" as a hamburger, "Crisp" as an apple crisp and "Turnover" as a seafood one.
    for (const name of ["Steak with fries", "Cheese with crackers", "Beans on toast", "Nuts with raisins", "Bun with melted cheddar", "Crisps with dip", "Turnover with apple filling", "Salad with grilled shrimp and corn", "Soup with noodles and greens"]) expect(dish(name), name).toBeNull();
  });
  test("a name that says something was left off", () => {
    expect(dish("Cheeseburger with no bun")).toBeNull();
    expect(dish("Lasagna without meat")).toBeNull();
  });
  test("odd names do no harm", () => {
    for (const name of ["", " with ", "with melon", "on toast", "constructor with ham", "with with with", "Grandma's surprise with rice"]) expect(dish(name), name).toBeNull();
  });
});

test("the screen says which part of the name USDA's recipe doesn't cover", () => {
  const show = (name: string) => {
    const recipe = recipeFor(file, name)!;
    return renderToStaticMarkup(createElement(DishFoods, { usual: recipe.foods, recipe: { status: "found", recipe }, rules: activeRules({ meds: [], team: "" }) })).replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&#x27;/g, "'");
  };
  expect(show("Steak tartare with raw egg yolk")).toContain(`From USDA's recipe for Steak tartare. It doesn't cover "with raw egg yolk". It shows what's common`);
  expect(show("Steak tartare")).not.toContain("doesn't cover");
});

test("the phone's own lookup uses it", async () => {
  const { lookupRecipe } = await import("@/lib/recipe-lookup");
  const net = (async () => new Response(JSON.stringify(file))) as unknown as typeof fetch;
  const found = await lookupRecipe("Eggs Benedict with ham", net);
  expect(found.status === "found" && found.recipe.dish).toBe("Egg, Benedict");
  expect(await lookupRecipe("Burger with grilled chicken patty", net)).toEqual({ status: "none" });
});
