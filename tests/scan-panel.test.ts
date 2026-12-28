import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import ScanPanel from "@/components/ScanPanel";
import type { EntryMode } from "@/lib/rules/types";

const nothing = () => {};
const render = (mode: EntryMode) =>
  renderToStaticMarkup(
    createElement(ScanPanel, {
      mode,
      onMode: nothing,
      product: { brand: "", name: "", text: "" },
      onProduct: nothing,
      menuText: "",
      onMenuText: nothing,
      pick: { product: null, menu: null },
      onPickProduct: nothing,
      onPickMenu: nothing,
    }),
  );

test("the typed-entry panel is named like the button that leads to it", () => {
  expect(render("product")).toMatch(/<h2[^>]*>Type it in<\/h2>/);
});

test("there is a place to type a plate of food: the second tab is for a menu or a dish", () => {
  // Every failed photo read ends with "type it in". For a plate that has to lead somewhere a plate fits.
  for (const html of [render("product"), render("menu")]) expect(html).toMatch(/<label for="mode-menu">Menu or dish<\/label>/);
  const menu = render("menu");
  expect(menu).toContain("Menu or dish, one per line");
  expect(menu).toContain("Dish name, a dash, then the description.");
});
