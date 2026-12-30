import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import RulesPage from "@/components/RulesPage";

const html = renderToStaticMarkup(createElement(RulesPage));

test("the rules page holds what left the main screen: how it decides, every rule, the sources and the limits", () => {
  for (const part of ["How it decides", "Rules in this app", "Sources", "Limits:"]) expect(html, part).toContain(part);
  expect(html).toMatch(/<a[^>]*class="key key--wide"[^>]*href="\/"[^>]*>Check a food<\/a>/);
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

test("the rules page says how much the rules look for, and names what stands behind Ask your team", () => {
  const html = renderToStaticMarkup(createElement(RulesPage));
  expect(html).toMatch(/The 39 rules look for \d{3} food and ingredient names and \d{3} dishes and drinks, from 31 sources\./);
  expect(html).toContain("a transplant center&#x27;s handout, the National Kidney Foundation&#x27;s list or a published");
  expect(html).toContain("are flagged only where they are the main ingredient");
  for (const s of ["USDA Food Safety and Inspection Service", "FDA consumer update: Grapefruit Juice", "National Kidney Foundation: Diet After Kidney Transplant", "Penn Medicine", "UChicago Medicine", "UPMC Children", "NIH National Center for Complementary and Integrative Health"]) expect(html, s).toContain(s);
});
