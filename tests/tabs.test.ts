import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import Hero from "@/components/Hero";
import Results from "@/components/Results";
import Scanner from "@/components/Scanner";
import ScanPanel from "@/components/ScanPanel";
import TabBar from "@/components/TabBar";
import { movedLine, readyLine } from "@/lib/messages";
import type { EntryMode } from "@/lib/rules/types";

/*
 * Barcode and Photo are two tabs (29 December 2026). The page was two phone screens tall before anything was scanned,
 * and half of that was the typing form. Each tab now has one main button, its own form folded away, and its own result.
 */
const nothing = () => {};
const el = (label: string): ReactNode => createElement("label", { className: "scanbtn" }, label);
const page = renderToStaticMarkup(createElement(Scanner));

describe("the bar at the foot of the screen", () => {
  const bar = (tab: EntryMode, photo = true) => renderToStaticMarkup(createElement(TabBar, { tab, photo, onTab: nothing }));
  test("has two tabs, Barcode then Photo, and marks the one that is open", () => {
    expect(bar("product")).toMatch(/<nav[^>]*aria-label="What to check"/);
    expect(bar("product")).toMatch(/<button[^>]*aria-current="page"[^>]*>.*?Barcode<\/button><button(?![^>]*aria-current)[^>]*>.*?Photo<\/button>/);
    expect(bar("menu")).toMatch(/<button(?![^>]*aria-current)[^>]*>.*?Barcode<\/button><button[^>]*aria-current="page"[^>]*>.*?Photo<\/button>/);
  });
  test("with photo reading off, the second tab is named for what is left there: typing a menu or a dish", () => {
    expect(bar("product", false)).toContain("Menu or dish");
    expect(bar("product", false)).not.toContain("Photo");
  });
  test("is on the page from the first moment, with Barcode open", () => {
    expect(page).toMatch(/<nav[^>]*class="tabs"/);
    expect(page).toMatch(/<button[^>]*aria-current="page"[^>]*>.*?Barcode<\/button>/);
  });
});

describe("each tab has one way to start", () => {
  const hero = (tab: EntryMode) => renderToStaticMarkup(createElement(Hero, { chip: "Tacrolimus", busy: false, tab, onScan: nothing, onProfile: nothing, photo: el("Take photo"), label: el("Photograph the label") }));
  test("Barcode: the barcode button, and a photo of the label for when a barcode isn't found", () => {
    expect(hero("product")).toMatch(/Scan barcode.*Packaged food.*Photograph the label/);
    expect(hero("product")).not.toContain("Take photo");
    expect(hero("product")).not.toContain("Plate or menu");
  });
  test("Photo: the photo button alone", () => {
    expect(hero("menu")).toMatch(/Take photo.*Plate or menu/);
    expect(hero("menu")).not.toContain("Scan barcode");
    expect(hero("menu")).not.toContain("Photograph the label");
  });
});

describe("typing is folded away, one form to a tab", () => {
  const panel = (mode: EntryMode, open = false) =>
    renderToStaticMarkup(
      createElement(ScanPanel, { mode, open, onOpen: nothing, product: { brand: "", name: "", text: "" }, onProduct: nothing, menuText: "", onMenuText: nothing, pick: { product: null, menu: null }, onPickProduct: nothing, onPickMenu: nothing }),
    );
  test("it is shut until someone opens it, and still named in the words every failed read uses", () => {
    expect(panel("product")).toMatch(/<details(?![^>]*open)[^>]*id="entry"[^>]*><summary[^>]*><h2 id="h-scan">Type it in<\/h2>/);
    expect(panel("product", true)).toMatch(/<details[^>]*open=""/);
  });
  test("the Barcode tab types a product and the Photo tab a menu or a dish, with nothing to switch between them", () => {
    expect(panel("product")).toContain('id="ptext"');
    expect(panel("product")).not.toContain('id="mtext"');
    expect(panel("menu")).toContain('id="mtext"');
    expect(panel("menu")).not.toContain('id="ptext"');
    for (const html of [panel("product"), panel("menu")]) expect(html).not.toContain('type="radio"');
  });
  test("the shut row says what can be typed", () => {
    expect(panel("product")).toMatch(/<summary.*Barcode number or ingredients.*<\/summary>/);
    expect(panel("menu")).toMatch(/<summary.*A menu or a dish.*<\/summary>/);
  });
});

describe("results", () => {
  test("nothing is shown under Results until there is a result, so an idle tab is one screen", () => {
    expect(page).not.toContain('id="h-results"');
    expect(page).not.toContain("Scan a barcode, photograph a label");
  });
  test("the safety notice is there either way", () => {
    expect(page).toContain("A result of No flags found never means safe");
  });
  const one = { name: "Granola bar", text: "oats, honey", flags: [], notes: [], statements: [], verdict: "none" as const };
  const results = (over: object) => renderToStaticMarkup(createElement(Results, { mode: "product", results: [one], profile: { meds: [], team: "" }, rules: [], ...over }));
  test("a result has a way to fix what was read, because the form it came from is folded away", () => {
    expect(results({ onFix: nothing })).toMatch(/<button[^>]*>Fix the name or ingredients<\/button>/);
    expect(results({ mode: "menu", onFix: nothing })).toMatch(/<button[^>]*>Fix the list<\/button>/);
  });
  test("a photo that turned out to be the other tab's kind of food says why the tab changed", () => {
    expect(movedLine("product")).toBe("That was a food label, so it's here under Barcode.");
    expect(movedLine("menu")).toBe("That was a menu, so it's here under Photo.");
    expect(movedLine("meal")).toBe("That was a plate of food, so it's here under Photo.");
    expect(results({ moved: movedLine("product") })).toContain("so it&#x27;s here under Barcode.");
  });
  test("an answer that arrives after someone has gone to the other tab says where it is", () => {
    expect(readyLine("menu")).toBe("Your answer is ready under Photo.");
    expect(readyLine("product")).toBe("Your answer is ready under Barcode.");
  });
});
