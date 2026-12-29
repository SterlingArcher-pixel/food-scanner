import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import Results from "@/components/Results";
import ScanPanel from "@/components/ScanPanel";
import { recipeMessage, recipeSource } from "@/lib/messages";
import { foodOf, recipeItem, recipeNotes } from "@/lib/recipe-check";
import { activeRules, checkItem } from "@/lib/rules/engine";
import type { Profile } from "@/lib/rules/types";

const nobody: Profile = { meds: [], team: "" };
const tac: Profile = { meds: ["tac"], team: "chorizo" };
const check = (name: string, lines: string[], p: Profile = nobody) => checkItem(recipeItem({ name, text: lines.join("\n") })!, activeRules(p), p, "recipe");
const notes = (name: string, lines: string[], p: Profile = nobody) => recipeNotes(activeRules(p), check(name, lines, p).flags, lines.join("\n"));

/* ---- checking a recipe ---- */

test("a recipe is one dish, however many lines its list has, and each flag says it is in the recipe", () => {
  const r = check("Spring salad", ["1 head romaine", "2 cups alfalfa sprouts", "1/2 cup raw goat cheese", "3 oz fresh chorizo", "zest of 1 grapefruit"], tac);
  expect(r.flags.map((f) => [f.rule.id, f.evidence, f.level])).toEqual(expect.arrayContaining([["sprouts", "recipe", "avoid"], ["unpasteurized", "recipe", "avoid"], ["grapefruit", "recipe", "avoid"]]));
  expect(r.flags.some((f) => f.rule.kind === "team")).toBe(true);
  expect(r.flags.find((f) => f.rule.id === "sprouts")!.matched).toBe("2 cups alfalfa sprouts");
  // Nobody is serving it, so there is no question for a server.
  expect(r.flags.every((f) => f.ask === "")).toBe(true);
});

test("the recipe's name still raises what such a dish usually has", () => {
  expect(check("Japanese Caesar salad", ["1 head butter lettuce", "2 tbsp miso"]).flags.map((f) => [f.rule.id, f.evidence])).toEqual([["raw_egg", "typical"]]);
});

test("nothing to check is not a result", () => {
  expect(recipeItem({ name: " ", text: "\n" })).toBeNull();
  expect(recipeItem({ name: "", text: "1 cup milk\n\n 2 eggs " })).toEqual({ name: "Recipe", text: "1 cup milk\n2 eggs" });
});

test("a line's food without its amount, its size or how it is cut", () => {
  const foods: Record<string, string> = {
    "1 lb (450 g) boneless, skinless chicken thighs, cut up": "boneless chicken thighs",
    "1½ pounds ground beef": "ground beef",
    "2 large eggs, beaten": "eggs",
    "¾ cup of whole milk": "whole milk",
    "200g feta cheese": "feta cheese",
    "2-3 tbsp. crumbled goat cheese (optional)": "crumbled goat cheese",
    "Salt and pepper": "Salt and pepper",
    "1 (15 oz) can chickpeas": "chickpeas",
    "4 slices thick-cut bacon": "thick-cut bacon",
  };
  for (const [line, food] of Object.entries(foods)) expect(foodOf(line), line).toBe(food);
});

test("what an ingredient list can't say: egg, meat and fish to cook, and cheese or milk to check the label of", () => {
  const list = ["1 lb ground beef", "2 large eggs", "8 oz salmon fillet", "1 cup crumbled goat cheese", "1/2 cup whole milk", "2 cups chicken stock", "1 can coconut milk", "1 eggplant", "8 oz egg noodles", "oyster mushrooms"];
  const out = notes("Supper", list);
  expect(out[0]).toMatch(/^Eggs: cooked until the yolk and white are firm, or pasteurized eggs in foods that aren't cooked\.$/);
  expect(out[1]).toMatch(/^Cook through: ground beef\. Ground meat cooked to 160°F/);
  expect(out[2]).toMatch(/^Cook through: salmon fillet\./);
  expect(out[3]).toBe("Look for “pasteurized” on the label: crumbled goat cheese.");
  expect(out).toHaveLength(4);
  expect(notes("Rice", ["1 cup rice", "1 onion"])).toEqual([]);
  // One a flag already covers isn't said twice.
  expect(notes("Dip", ["1 raw egg yolk", "1 cup raw milk"])).toEqual([]);
});

test("a creamy dressing made from scratch is still asked about", () => {
  expect(notes("Salad", ["1/2 cup mayonnaise", "lettuce"])[0]).toBe("Made with raw egg if it's homemade: mayonnaise.");
});

/* ---- the screen ---- */

const card = (name: string, lines: string[]) => {
  const p = nobody, rules = activeRules(p), r = check(name, lines, p);
  return renderToStaticMarkup(createElement(Results, { mode: "recipe", results: [r], profile: p, rules, made: () => createElement("p", null, "NOTES") }));
};

test("a recipe with nothing on the list ends in the neutral words, with the notes under it", () => {
  const html = card("Rice bowl", ["1 cup rice", "2 eggs"]);
  expect(html).toContain("No flags found");
  expect(html).toContain("NOTES");
  expect(html).not.toMatch(/\bsafe\b/i);
  expect(card("Pie", [])).toContain("Add its ingredients to check them");
  expect(renderToStaticMarkup(createElement(Results, { mode: "recipe", results: [], profile: nobody, rules: activeRules(nobody) }))).toContain("Paste a recipe link, or a recipe’s ingredients, to check it.");
});

test("the third tab holds the recipe's own form and no samples", () => {
  const html = renderToStaticMarkup(
    createElement(ScanPanel, { mode: "recipe", onMode: () => {}, product: { brand: "", name: "", text: "" }, onProduct: () => {}, menuText: "", onMenuText: () => {}, pick: { product: null, menu: null }, onPickProduct: () => {}, onPickMenu: () => {}, recipe: createElement("p", null, "FORM") }),
  );
  expect(html).toMatch(/id="mode-recipe"[^>]*checked/);
  expect(html).toContain("FORM");
  expect(html).not.toContain("Made-up samples");
  expect(html).not.toContain('id="ptext"');
});

/* ---- the words ---- */

test("every way a link can fail says what happened and what still works", () => {
  for (const code of ["bad_link", "refused", "not_found", "not_page", "unreachable", "no_recipe", "other_language", "too_many", "", "anything"]) {
    expect(recipeMessage(code), code).toMatch(/[Pp]aste the ingredients below/);
    expect(recipeMessage(code), code).not.toMatch(/error|\b\d{3}\b/i);
  }
  expect(recipeMessage("unreachable")).toMatch(/^Couldn't open that page/);
  expect(recipeMessage("no_recipe")).toMatch(/couldn't find an ingredient list/);
});

test("a list that was read says where from, how many, and to compare it", () => {
  const got = { name: "Pie", ingredients: ["a", "b", "c"], others: 0, url: "https://www.example.com/pie", site: "example.com" };
  expect(recipeMessage("found", got)).toBe("Read 3 ingredients from example.com. The result is below.");
  expect(recipeSource(got)).toBe("Compare the list with the page. Some sites publish only part of theirs.");
  expect(recipeSource({ ...got, others: 1 })).toMatch(/^This page has 2 recipes, and only this one was read\. Compare/);
  expect(recipeSource({ ...got, cut: true })).toMatch(/^The list was too long to read in full, so its end is missing\. Compare/);
});

/* ---- the route ---- */

const PAGE = `<script type="application/ld+json">${JSON.stringify({ "@type": "Recipe", name: "Miso Caesar", recipeIngredient: ["1 head lettuce, chopped", "2 tbsp white miso", "1 cup mayonnaise", "salt"] })}</script>`;
const open = vi.fn();
let log: ReturnType<typeof vi.spyOn>, warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.resetModules();
  open.mockReset();
  vi.doMock("@/lib/open-page", async (load) => ({ ...(await load<typeof import("@/lib/open-page")>()), openPage: open }));
  log = vi.spyOn(console, "log").mockImplementation(() => {});
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.doUnmock("@/lib/open-page");
  vi.restoreAllMocks();
});
const post = async (body: unknown, ip = "10.1.1.1") => {
  const { POST } = await import("@/app/api/recipe/route");
  return POST(new Request("http://localhost/api/recipe", { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip }, body: typeof body === "string" ? body : JSON.stringify(body) }));
};
const said = (spy: { mock: { calls: unknown[][] } }) => spy.mock.calls.map((c) => c.join(" ")).join("\n");

test("the route opens the link and returns the recipe, and the log holds no link, site or food", async () => {
  open.mockResolvedValue({ url: "https://www.arcticgrub.com/miso", body: PAGE, partial: false });
  const res = await post({ link: "Look at this https://arcticgrub.com/miso#x" });
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ name: "Miso Caesar", ingredients: ["1 head lettuce, chopped", "2 tbsp white miso", "1 cup mayonnaise", "salt"], others: 0, url: "https://www.arcticgrub.com/miso", site: "arcticgrub.com" });
  expect(open.mock.calls[0][0].href).toBe("https://arcticgrub.com/miso");
  expect(said(log)).toMatch(/^\[recipe\] ok ms=\d+ chars=\d+ lines=4$/);
  expect(said(log) + said(warn)).not.toMatch(/arctic|miso|caesar|http/i);
});

test("a link that can't be used is refused without opening anything", async () => {
  for (const body of [{ link: "http://169.254.169.254/latest" }, { link: "not a link" }, {}, { link: 5 }, "{", "null"]) {
    const res = await post(body);
    expect(res.status, JSON.stringify(body)).toBe(400);
    expect(await res.json()).toEqual({ error: "bad_link" });
  }
  expect(open).not.toHaveBeenCalled();
});

test("each failure reaches the phone as its own word, and the log says the status and no more", async () => {
  const { PageError } = await import("@/lib/open-page");
  open.mockRejectedValue(new PageError("refused", 403));
  let res = await post({ link: "https://a.com/x" });
  expect([res.status, await res.json()]).toEqual([502, { error: "refused" }]);
  expect(said(warn)).toMatch(/^\[recipe\] failed reason=refused status=403 ms=\d+$/);
  open.mockResolvedValue({ url: "https://a.com/x", body: "<p>About us</p>", partial: false });
  res = await post({ link: "https://a.com/x" });
  expect([res.status, await res.json()]).toEqual([502, { error: "no_recipe" }]);
  open.mockResolvedValue({ url: "https://a.com/x", body: PAGE.replace("1 head lettuce, chopped", "200 g Mehl").replace("2 tbsp white miso", "3 Eier").replace("1 cup mayonnaise", "250 ml Milch").replace('"salt"', '"Salz"'), partial: false });
  res = await post({ link: "https://a.com/x" });
  expect(await res.json()).toEqual({ error: "other_language" });
  open.mockRejectedValue(new Error("boom"));
  expect(await (await post({ link: "https://a.com/x" })).json()).toEqual({ error: "unreachable" });
});

test("a page that was too long to read says its list may be cut, and one connection can't open links without end", async () => {
  open.mockResolvedValue({ url: "https://a.com/x", body: PAGE, partial: true });
  expect(await (await post({ link: "https://a.com/x" })).json()).toMatchObject({ cut: true });
  let last = 200;
  for (let i = 0; i < 60 && last !== 429; i++) last = (await post({ link: "https://a.com/x" }, "10.1.1.9")).status;
  expect(last).toBe(429);
  expect((await post({ link: "https://a.com/x" }, "10.1.1.10")).status).toBe(200);
});

/* ---- what 864 real recipes showed ---- */

const all: Profile = { meds: ["tac", "tacxr", "myc"], team: "" };
const ids = (name: string, lines: string[]) => check(name, lines, all).flags.map((f) => f.rule.sameAs || f.rule.id);

test("words that only look like a food on the list", () => {
  expect(ids("Cinnamon rolls", ["flour", "for making the glaze: sugar"])).toEqual([]);
  expect(ids("Lobster rolls", ["4 split-top hot dog buns", "butter"])).toEqual([]);
  expect(ids("Frittata", ["6 Campari tomatoes", "salt"])).toEqual([]);
  expect(ids("Lemon chicken", ["1 lb chicken, seared over medium-high heat"])).toEqual([]);
  // And still there when they are the food.
  expect(ids("Hosomaki", ["rice"])).toContain("raw_fish");
  expect(ids("Corn dogs", ["6 hot dogs"])).toContain("deli_meat");
  expect(ids("Spritz", ["2 oz Campari"])).toContain("alcohol_xr");
  expect(ids("Toast", ["2 eggs, over medium"])).toContain("raw_egg");
});

test("how a restaurant usually serves something isn't said of a recipe, whose list says what is in it", () => {
  expect(ids("Smash Burgers", ["1 lb ground beef", "4 burger buns"])).toEqual([]);
  expect(notes("Smash Burgers", ["1 lb ground beef"])[0]).toMatch(/^Cook through: ground beef\. Ground meat cooked to 160°F/);
  expect(ids("Pasta", ["2 tbsp freshly squeezed lemon juice"])).toEqual([]);
  expect(ids("Peanut noodles", ["1 pack ramen noodles"])).toEqual([]);
  expect(ids("Buffalo wings", ["2 lb wings"])).toEqual([]);
  // What is in the making of the dish itself still is, and so is a sauce that comes as an ingredient.
  expect(ids("Tiramisu", ["ladyfingers", "mascarpone"])).toEqual(["raw_egg"]);
  expect(ids("BLT", ["2 tbsp aioli"])).toEqual(["raw_egg"]);
  expect(ids("Glazed ham", ["1/2 cup orange marmalade"])).toEqual(["seville"]);
});

test("a salad you make isn't a premade one, until the list has one in it", () => {
  expect(ids("Best Chicken Salad", ["2 cups cooked chicken", "celery"])).toEqual([]);
  expect(ids("Picnic plate", ["1 cup potato salad"])).toEqual(["deli_salad"]);
});

test("raw on a recipe's list may only mean not cooked yet, so it is a question and never dropped", () => {
  const shrimp = check("Shrimp tacos", ["1 lb raw shrimp"]).flags[0];
  expect([shrimp.rule.id, shrimp.level]).toEqual(["raw_fish", "ask"]);
  expect(shrimp.labelNote).toBe("A recipe often says raw for something it cooks later. If this stays raw, avoid it.");
  expect(check("No-bake custard", ["2 raw egg yolks"]).flags[0]).toMatchObject({ level: "ask" });
  // Sprouts, milk and anything named for being eaten raw keep their level.
  expect(check("Toast", ["1 cup raw milk"]).flags[0].level).toBe("avoid");
  expect(check("Bowl", ["4 oz salmon sashimi", "raw shrimp"]).flags[0].level).toBe("avoid");
});

test("wine in a recipe keeps its card and says what the label is about", () => {
  const f = check("Risotto", ["1/2 cup dry white wine"], all).flags[0];
  expect([f.rule.id, f.level]).toEqual(["alcohol_xr", "avoid"]);
  expect(f.labelNote).toBe("The labels are about alcoholic drinks. For a dish cooked with alcohol, ask your team.");
});

test("notes keep to what's worth a look", () => {
  expect(notes("Bake", ["1 cup shredded parmesan", "2 cups milk", "1/2 tsp chicken seasoning", "1 beef bouillon cube"])).toEqual([]);
  expect(notes("Supper", ["2 salmon steaks (6 oz (170 g) each)"])[0]).toMatch(/^Cook through: salmon steaks\. (?!Ground)/);
  expect(foodOf("/ 1 c parmesan (grated (finely))")).toBe("parmesan");
});
