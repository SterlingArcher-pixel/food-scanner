import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import ScanPanel, { type Typing } from "@/components/ScanPanel";

const nothing = () => {};
const render = (kind: Typing) =>
  renderToStaticMarkup(
    createElement(ScanPanel, {
      kind,
      onKind: nothing,
      product: { brand: "", name: "", text: "" },
      onProduct: nothing,
      menuText: "",
      onMenuText: nothing,
      pick: { product: null, menu: null },
      onPickProduct: nothing,
      onPickMenu: nothing,
    }),
  );

test("there is a place to type a plate of food: the second choice is for a menu or a dish", () => {
  // Every failed photo read ends with "type it in". For a plate that has to lead somewhere a plate fits.
  const menu = render("menu");
  expect(menu).toContain("Menu or dish, one per line");
  expect(menu).toContain("Dish name, a dash, then the description.");
});

test("a barcode number has a place of its own, so there is one button for what is on screen", () => {
  expect(render("number")).not.toContain('id="pname"');
  expect(render("number")).not.toContain("made-up");
  expect(render("product")).not.toContain("Barcode number <");
});
