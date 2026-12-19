import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import RulesPage from "@/components/RulesPage";

const html = renderToStaticMarkup(createElement(RulesPage));

test("the rules page holds what left the main screen: how it decides, every rule, the sources and the limits", () => {
  for (const part of ["How it decides", "Rules in this app", "Sources", "Limits:"]) expect(html, part).toContain(part);
  expect(html).toMatch(/<a[^>]*href="\/"[^>]*>Back to the scanner<\/a>/);
});
test("the page names all three places a barcode is looked up, and what each one is", () => {
  for (const part of ["Open Food Facts", "USDA FoodData Central", "NIH&#x27;s Dietary Supplement Label Database"]) expect(html, part).toContain(part);
  expect(html).toContain("NIH records what a supplement label says and doesn&#x27;t check it");
});
test("the rules table names the three levels a printed ingredient can get", () => {
  for (const level of [">Avoid<", ">Check<", ">Ask your team<"]) expect(html, level).toContain(level);
  expect(html).not.toContain("Methotrexate");
});
test("the food-safety rules are for anyone with a weakened immune system, on a medication or not", () => {
  expect(html).toContain("Everyone with a weakened immune system");
  expect(html).not.toContain("Everyone on an immunosuppressant");
});

test("the rules page says what a photo of a meal can and can't show", () => {
  const html = renderToStaticMarkup(createElement(RulesPage));
  expect(html).toContain("a menu or a plate of food");
  expect(html).toContain("A photo of a meal shows only what is on top");
  expect(html).toContain("never ends as No flags found");
});
