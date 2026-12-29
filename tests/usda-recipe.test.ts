import { expect, test } from "vitest";
import { fetchUsdaRecipe, parseUsdaRecipe, tidyIngredient, usdaRecipeUrl } from "@/lib/usda-recipe";
import { lookupRecipe } from "@/lib/recipe-lookup";

const inputs = (...names: string[]) => names.map((foodDescription, i) => ({ foodDescription, rank: i + 1 }));
// The first three are USDA's own entries as its service returned them on 28 December 2026, cut to the fields used here.
const tomato = {
  totalHits: 411,
  foods: [
    { fdcId: 2709757, description: "Soup, tomato", dataType: "Survey (FNDDS)", finalFoodInputFoods: inputs("Mirepoix, cooked, as ingredient", "Beverages, water, tap, drinking", "Vegetable oil, NFS", "Salt, table", "Tomatoes, cooked, as ingredient", "Tomato products, canned, puree, without salt added") },
    { fdcId: 2709758, description: "Soup, cream of tomato", dataType: "Survey (FNDDS)", finalFoodInputFoods: inputs("Mirepoix, cooked, as ingredient", "Beverages, water, tap, drinking", "Flour, wheat, all-purpose, enriched, bleached", "Cream, heavy", "Tomatoes, cooked, as ingredient", "Vegetable oil, NFS", "Salt, table", "Tomato products, canned, puree, without salt added") },
    { fdcId: 2709759, description: "Soup, tomato, canned", dataType: "Survey (FNDDS)", finalFoodInputFoods: inputs("Beverages, water, tap, drinking", "Onions, cooked, as ingredient", "Sugars, granulated", "Flour, rice, glutinous", "Vegetable oil, NFS", "Salt, table") },
    { fdcId: 1, description: "Tomato, raw", dataType: "Survey (FNDDS)", finalFoodInputFoods: inputs("Tomatoes, raw") },
  ],
};
const names = (r: ReturnType<typeof parseUsdaRecipe>, often: string) => r!.foods.filter((f) => f.often === often).map((f) => f.name);

test("USDA's ingredient names come out in plain words", () => {
  const plain: [string, string[]][] = [
    ["Mirepoix, cooked, as ingredient", ["onion", "carrot", "celery"]],
    ["Beverages, water, tap, drinking", []],
    ["Water, tap", []],
    ["Vegetable oil, NFS", ["vegetable oil"]],
    ["Salt, table", ["salt"]],
    ["Tomatoes, cooked, as ingredient", ["tomato"]],
    ["Tomato products, canned, puree, without salt added", ["tomato puree"]],
    ["Flour, wheat, all-purpose, enriched, bleached", ["flour"]],
    ["Flour, rice, glutinous", ["rice flour"]],
    ["Cream, heavy", ["heavy cream"]],
    ["Cream, fluid, heavy whipping", ["heavy cream"]],
    ["Cream, sour, cultured", ["sour cream"]],
    ["Sugars, granulated", ["sugar"]],
    ["Onions, cooked, as ingredient", ["onion"]],
    ["Cheese, cheddar", ["cheddar cheese"]],
    ["Cheese, mozzarella, part skim milk", ["mozzarella cheese"]],
    ["Cheese, natural, Mozzarella, part skim milk", ["mozzarella cheese"]],
    ["Milk, whole, 3.25% milkfat", ["milk"]],
    ["Butter, with salt", ["butter"]],
    ["Egg, whole, raw, fresh", ["egg"]],
    ["Beef, ground, 80% lean meat / 20% fat, raw", ["ground beef"]],
    ["Pork, cured, bacon, cooked", ["bacon"]],
    ["Soup, stock, beef, home-prepared", ["beef stock"]],
    ["Soup, chicken broth, canned, prepared with equal volume water, commercial", ["chicken broth"]],
    ["Spices, pepper, black", ["black pepper"]],
    ["Oil, olive, salad or cooking", ["olive oil"]],
    ["Potatoes, boiled, cooked without skin", ["potato"]],
    ["Asparagus, cooked", ["asparagus"]],
    // Seen on the live site on 28 December 2026, in USDA's tortilla and chicken noodle soups.
    ["Vegetables as ingredient in soups", ["vegetables"]],
    ["Chicken as ingredient in recipes", ["chicken"]],
    ["Snacks, tortilla chips, plain, white corn", ["tortilla chips"]],
  ];
  for (const [usda, want] of plain) expect(tidyIngredient(usda), usda).toEqual(want);
});

test("a dish is matched to USDA's name for the same words, in any order", () => {
  expect(parseUsdaRecipe("Creamy tomato soup", tomato)?.dish).toBe("Soup, cream of tomato");
  expect(parseUsdaRecipe("TOMATO SOUPS", tomato)?.dish).toBe("Soup, tomato");
  expect(parseUsdaRecipe("Creamy tomato soup", tomato)?.url).toBe("https://fdc.nal.usda.gov/food-details/2709758/nutrients");
});

test("a dish USDA doesn't have is nothing, never the nearest one", () => {
  for (const dish of ["Roasted tomato and fennel soup", "Avgolemono", "Soup", "Tomato", "Scrambled eggs with onions", "!!", ""]) {
    expect(parseUsdaRecipe(dish, tomato), dish).toBeNull();
  }
  expect(parseUsdaRecipe("Avgolemono", { totalHits: 0, foods: [] })).toBeNull();
});

test("what USDA's own version holds is usual, and what a one-word variation adds is sometimes", () => {
  const r = parseUsdaRecipe("Tomato soup", tomato);
  expect(names(r, "usually")).toEqual(["onion", "carrot", "celery", "vegetable oil", "salt", "tomato", "tomato puree"]);
  expect(names(r, "sometimes")).toEqual(["flour", "heavy cream", "sugar", "rice flour"]);
  expect(r!.foods.every((f) => f.by === "usda" && f.late === false)).toBe(true);
  expect(names(parseUsdaRecipe("Cream of tomato soup", tomato), "usually")).toContain("heavy cream");
});

test("an answer that isn't a search result is an outage, not a missing recipe", () => {
  expect(() => parseUsdaRecipe("Tomato soup", { error: { code: "OVER_RATE_LIMIT" } })).toThrow();
  expect(() => parseUsdaRecipe("Tomato soup", null)).toThrow();
});

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

test("only the dish's plain words are searched for, in USDA's survey foods, and a private key stays out of the address", async () => {
  expect(usdaRecipeUrl("Creamy tomato soup!")).toBe("https://api.nal.usda.gov/fdc/v1/foods/search?query=cream%20tomato%20soup&dataType=Survey%20(FNDDS)&pageSize=15");
  const seen: { url: string; key: string | null }[] = [];
  const fake = (async (url: string | URL | Request, init?: RequestInit) => {
    seen.push({ url: String(url), key: new Headers(init?.headers).get("x-api-key") });
    return reply(tomato);
  }) as typeof fetch;
  expect((await fetchUsdaRecipe("Tomato soup", { apiKey: "my-own-key", fetchImpl: fake }))?.dish).toBe("Soup, tomato");
  expect(seen[0].url).not.toContain("my-own-key");
  expect(seen[0].key).toBe("my-own-key");
  // One word is too little to match a dish on, so USDA isn't asked.
  expect(await fetchUsdaRecipe("Soup", { apiKey: "my-own-key", fetchImpl: fake })).toBeNull();
  expect(seen.length).toBe(1);
});

test("the phone asks the server, then USDA itself when the server couldn't, and says so when both fail", async () => {
  const recipe = parseUsdaRecipe("Tomato soup", tomato);
  const calls: string[] = [];
  const net = (server: () => Response, usda: () => Response) =>
    (async (url: string | URL | Request) => {
      calls.push(String(url));
      return String(url).startsWith("/api/") ? server() : usda();
    }) as typeof fetch;
  expect(await lookupRecipe("Tomato soup", net(() => reply({ status: "found", recipe }), () => reply({}, 500)))).toEqual({ status: "found", recipe });
  expect(calls).toEqual(["/api/recipe"]);
  expect(await lookupRecipe("Pho", net(() => reply({ status: "none" }), () => reply({}, 500)))).toEqual({ status: "none" });
  expect((await lookupRecipe("Tomato soup", net(() => reply({ status: "not_asked" }), () => reply(tomato)))).status).toBe("found");
  expect((await lookupRecipe("Tomato soup", net(() => reply({ status: "error" }), () => reply({}, 429)))).status).toBe("down");
});

test("a soup is found when its name leaves the word soup out", () => {
  expect(parseUsdaRecipe("Cream of tomato", tomato)?.dish).toBe("Soup, cream of tomato");
  // One word still isn't a dish.
  expect(parseUsdaRecipe("Tomato", tomato)).toBeNull();
});

test("USDA turning a good search away is asked again, and a rate limit never is", async () => {
  // The live site saw the same search refused with a 400 page and answered a minute later.
  const run = async (statuses: number[]) => {
    const asked: string[] = [];
    const fake = (async (url: string | URL | Request, init?: RequestInit) => {
      asked.push((init?.method || "GET") + " " + String(url).split("?")[0].split("/").pop());
      const status = statuses[asked.length - 1] ?? 500;
      return status === 200 ? reply(tomato) : new Response("<html>400 Bad Request</html>", { status });
    }) as typeof fetch;
    const got = await fetchUsdaRecipe("Tomato soup", { apiKey: "my-own-key", fetchImpl: fake }).then((r) => r?.dish, (e: Error) => e.message.slice(0, 21));
    return { got, asked: asked.length };
  };
  expect(await run([400, 200])).toEqual({ got: "Soup, tomato", asked: 2 });
  expect(await run([400, 502, 200])).toEqual({ got: "Soup, tomato", asked: 3 });
  expect(await run([400, 400, 400, 200])).toEqual({ got: "unreachable: HTTP 400", asked: 3 });
  expect(await run([429, 200])).toEqual({ got: "unreachable: HTTP 429", asked: 1 });
  expect(await run([403, 200])).toEqual({ got: "unreachable: HTTP 403", asked: 1 });
});
