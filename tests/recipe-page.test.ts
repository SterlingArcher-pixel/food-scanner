import { expect, test } from "vitest";
import { readRecipe } from "@/lib/recipe-page";

const page = (...scripts: unknown[]) =>
  "<!doctype html><html><head><title>x</title>" + scripts.map((s) => `<script type="application/ld+json">${typeof s === "string" ? s : JSON.stringify(s)}</script>`).join("") + "</head><body><p>Ingredients: a story</p></body></html>";
const salad = { "@context": "https://schema.org", "@type": "Recipe", name: "Spring Salad", recipeIngredient: ["1 head romaine", "1 cup vegan feta", "1/2 tsp cardamom"] };

test("the ingredient list a recipe site publishes for search engines", () => {
  expect(readRecipe(page(salad))).toEqual({ name: "Spring Salad", ingredients: ["1 head romaine", "1 cup vegan feta", "1/2 tsp cardamom"], others: 0 });
});

test("the recipe is found wherever the page puts it", () => {
  const want = readRecipe(page(salad));
  expect(readRecipe(page({ "@context": "https://schema.org", "@graph": [{ "@type": "WebPage" }, { "@type": "Person", name: "Cook" }, salad] }))).toEqual(want);
  expect(readRecipe(page([{ "@type": "Organization" }, salad]))).toEqual(want);
  expect(readRecipe(page({ "@type": "WebPage", mainEntity: salad }))).toEqual(want);
  expect(readRecipe(page({ ...salad, "@type": ["Recipe", "NewsArticle"] }))).toEqual(want);
  expect(readRecipe(page({ ...salad, "@type": "http://schema.org/Recipe" }))).toEqual(want);
  expect(readRecipe(page({ "@type": "WebSite" }, "not json at all {", salad))).toEqual(want);
  expect(readRecipe(`<SCRIPT data-x='1' type='application/ld+json' class="y">\n${JSON.stringify(salad)}\n</SCRIPT>`)).toEqual(want);
});

test("the untidy ways sites write it", () => {
  // Line breaks inside a string, a comment wrapper, a trailing comma, a trailing semicolon.
  expect(readRecipe(page('<!-- {"@type":"Recipe","name":"Dip\n of the day","recipeIngredient":["1 cup\tyogurt","dill",]}; -->'))).toEqual({ name: "Dip of the day", ingredients: ["1 cup yogurt", "dill"], others: 0 });
  expect(readRecipe(page('//<![CDATA[\n{"@type":"Recipe","name":"Dip","recipeIngredient":["dill","salt"]}\n//]]>'))?.ingredients).toEqual(["dill", "salt"]);
  // Entities, some written twice over, and tags.
  expect(readRecipe(page({ ...salad, name: "Mac &amp;amp; Cheese", recipeIngredient: ["&frac12; cup <a href='/x'>raw&nbsp;milk</a>", "&#189; tsp salt &#038; pepper", "1&#x2F;4 cup Gruy&egrave;re", "  ", "2 eggs<br/>beaten"] }))).toEqual({
    name: "Mac & Cheese",
    ingredients: ["½ cup raw milk", "½ tsp salt & pepper", "1/4 cup Gruyère", "2 eggs beaten"],
    others: 0,
  });
  // One string for the whole list, the older property name, objects in place of strings.
  expect(readRecipe(page({ ...salad, recipeIngredient: "1 cup milk\n2 eggs<br>salt" }))?.ingredients).toEqual(["1 cup milk", "2 eggs", "salt"]);
  expect(readRecipe(page({ "@type": "Recipe", name: "Old", ingredients: ["milk", "eggs"] }))?.ingredients).toEqual(["milk", "eggs"]);
  expect(readRecipe(page({ ...salad, recipeIngredient: [{ "@type": "HowToSupply", name: "milk" }, { "@type": "ItemList", itemListElement: ["eggs", { text: "salt" }] }] }))?.ingredients).toEqual(["milk", "eggs", "salt"]);
});

test("a page with more than one recipe says so, and the page's own recipe is read first", () => {
  const dressing = { "@type": "Recipe", name: "Dressing", recipeIngredient: ["1 raw egg yolk", "oil"] };
  expect(readRecipe(page(salad, dressing))).toMatchObject({ name: "Spring Salad", others: 1 });
  // The same recipe printed twice is one recipe.
  expect(readRecipe(page(salad, salad))).toMatchObject({ others: 0 });
  // A card for another recipe, with a name and no list, isn't one that can be checked.
  expect(readRecipe(page({ "@type": "Recipe", name: "Related" }, salad))).toMatchObject({ name: "Spring Salad", others: 0 });
});

test("a list written into the page itself, when there is no other", () => {
  const html = '<div itemscope itemtype="https://schema.org/Recipe"><h1 itemprop="name">Tom&#8217;s Dip</h1><ul><li itemprop="recipeIngredient">1 cup <b>yogurt</b></li><li class="x" itemprop=recipeIngredient>dill</li></ul></div>';
  expect(readRecipe(html)).toMatchObject({ ingredients: ["1 cup yogurt", "dill"], others: 0 });
  expect(readRecipe('<div itemtype="http://schema.org/Recipe"><meta itemprop="ingredients" content="milk &amp; honey"><meta itemprop="ingredients" content="eggs"></div>')?.ingredients).toEqual(["milk & honey", "eggs"]);
});

test("no recipe is null, never an empty list that could look checked", () => {
  expect(readRecipe("<html><body>Page not found</body></html>")).toBeNull();
  expect(readRecipe(page({ "@type": "Recipe", name: "Locked", recipeIngredient: [] }))).toBeNull();
  expect(readRecipe(page({ "@type": "Article", name: "10 recipes", recipeIngredient: ["milk"] }))).toBeNull();
  expect(readRecipe("")).toBeNull();
});

test("a hostile page can't hang it or fill the phone", () => {
  const deep = '{"a":'.repeat(5000) + "1" + "}".repeat(5000);
  const t = Date.now();
  expect(readRecipe(page(deep, salad))?.name).toBe("Spring Salad");
  expect(readRecipe('<script type="application/ld+json">'.repeat(20000))).toBeNull();
  expect(readRecipe('<li itemprop="recipeIngredient">'.repeat(20000))).toBeNull();
  const big = readRecipe(page({ ...salad, name: "n".repeat(5000), recipeIngredient: Array.from({ length: 5000 }, (_, i) => i + " " + "x".repeat(5000)) }))!;
  expect(big.name.length).toBeLessThanOrEqual(160);
  expect(big.ingredients.length).toBeLessThanOrEqual(150);
  expect(Math.max(...big.ingredients.map((l) => l.length))).toBeLessThanOrEqual(2000);
  expect(Date.now() - t).toBeLessThan(2000);
});

test("a list written as one long piece is split, and is never cut short without saying so", () => {
  // Ina Garten's site puts the whole list in one entry. Everything after 300 characters was being lost.
  const long = Array.from({ length: 20 }, (_, i) => `${i} cups of something with a long name`);
  expect(readRecipe(page({ ...salad, recipeIngredient: [long.join("\n")] }))?.ingredients).toEqual(long);
  const run = "3 tablespoons red pepper powder 2 onions, chopped. " + "x".repeat(900) + " raw oysters";
  expect(readRecipe(page({ ...salad, recipeIngredient: run }))?.ingredients.join(" ")).toContain("raw oysters");
  expect(readRecipe(page(salad))!.cut).toBeUndefined();
  expect(readRecipe(page({ ...salad, recipeIngredient: Array.from({ length: 400 }, (_, i) => `${i} eggs`) }))).toMatchObject({ cut: true });
});

test("a data block that isn't quite JSON still gives up its list", () => {
  const bad = '{"@type":"Recipe","name":"Spicy \\"Beans\\"","description":"a "quoted" word","recipeIngredient":["1 tbsp oil","1 stalk (7\\" long) celery"],"x":}';
  expect(readRecipe(page(bad))).toMatchObject({ name: 'Spicy "Beans"', ingredients: ["1 tbsp oil", '1 stalk (7" long) celery'] });
});

test("a list marked up on the page: one element for all of it, nested elements, or no recipe type around it", () => {
  expect(readRecipe('<div itemprop="ingredients"><p><strong>Meatballs</strong><br> 400 g lamb<br> 2 eggs</p><p>salt</p></div>')?.ingredients).toEqual(["Meatballs", "400 g lamb", "2 eggs", "salt"]);
  expect(readRecipe('<div itemprop="recipeIngredient"><div class="ingredient"><div><p>2 onions</p></div></div><div class="ingredient"><p>1 bun</p></div></div><div>Not this</div>')?.ingredients).toEqual(["2 onions", "1 bun"]);
  expect(readRecipe('<meta itemprop="ingredients" content="&lt;p&gt;3 tbsp oil&lt;br /&gt; 1 lb chicken&lt;/p&gt;">')?.ingredients).toEqual(["3 tbsp oil", "1 lb chicken"]);
});

test("with nothing published, the list under the page's own Ingredients heading is used and marked as such", () => {
  const html = '<h1>Fig bars</h1><div class="recipe-ingredients"><h2>Ingredients</h2><ul><li>1 cup <b>figs</b></li><li>2 eggs</li></ul></div><div class="related"><ul><li>Other recipe</li></ul></div>';
  expect(readRecipe(html)).toEqual({ name: "Fig bars", ingredients: ["1 cup figs", "2 eggs"], others: 0, shown: true });
  // One stray item isn't a list.
  expect(readRecipe('<nav><ul class="ingredients-menu"><li>Shop ingredients</li></ul></nav>')).toBeNull();
});

test("when the page shows more than the site publishes, what was left out is added", () => {
  const html = page({ ...salad, name: "Cake", recipeIngredient: ["250 g plain flour", "2 eggs"] }) +
    '<div class="ingredients_x1"><ul><li>250g plain flour</li><li>2 eggs</li></ul><h3>Icing</h3><ul><li>350ml whole milk</li><li>1 raw egg white</li></ul></div>';
  expect(readRecipe(html)).toMatchObject({ name: "Cake", ingredients: ["250 g plain flour", "2 eggs", "350ml whole milk", "1 raw egg white"], shown: true });
});

test("a list that came without a name takes the page's own", () => {
  const list = '<li itemprop="ingredients">egg yolk</li><li itemprop="ingredients">oil</li>';
  expect(readRecipe('<title>Site</title><h1 class="a">Miso <em>Caesar</em></h1>' + list)?.name).toBe("Miso Caesar");
  expect(readRecipe('<meta property="og:title" content="Miso Caesar &amp; more"><title>Site</title>' + list)?.name).toBe("Miso Caesar & more");
  expect(readRecipe("<title>Miso Caesar | Site</title>" + list)?.name).toBe("Miso Caesar | Site");
});

test("one word isn't an ingredient list", () => {
  expect(readRecipe(page({ ...salad, recipeIngredient: "Chicken" }))).toBeNull();
  const shown = '<div class="ingredients"><ul><li>1 chicken</li><li>150ml red wine</li><li>2 onions</li></ul></div>';
  expect(readRecipe(page({ ...salad, recipeIngredient: "Chicken" }) + shown)).toMatchObject({ name: "Spring Salad", ingredients: ["1 chicken", "150ml red wine", "2 onions"], shown: true });
});
