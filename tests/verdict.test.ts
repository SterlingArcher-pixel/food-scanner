import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import Results from "@/components/Results";
import { verdictWords } from "@/components/Verdict";
import { activeRules, checkItem } from "@/lib/rules/engine";
import { productResult } from "@/lib/scan-apply";
import type { ItemResult, Mode, Profile } from "@/lib/rules/types";
import { recalledFirst } from "@/lib/result-state";

/* The overall answer on one food is the first thing printed: a shape, a word and a color, never a color alone. */

const tac: Profile = { meds: ["tac"], team: "" };
const rules = activeRules(tac);
const show = (mode: Mode, results: ItemResult[], over: object = {}) => renderToStaticMarkup(createElement(Results, { mode, results, profile: tac, rules, ...over }));
const product = (name: string, text: string) => productResult({ brand: "", name, text }, rules, tac);
const banner = (html: string) => html.match(/<h1 class="verdict[^>]*>.*?<\/h1>/)?.[0] ?? "";
const words = (html: string) => banner(html).replace(/<svg.*?<\/svg>/g, "").replace(/<[^>]*>/g, "");

describe("the answer banner", () => {
  test("says Avoid, with its own shape", () => {
    const html = show("product", [product("Citrus Blend Juice", "Water, grapefruit juice concentrate. Pasteurized.")]);
    expect(banner(html)).toContain("verdict--avoid");
    expect(banner(html)).toContain("<svg");
    expect(words(html)).toBe("Avoid");
  });
  test("a flag gets the stamp, and No flags found never does, so nothing about it reads as a pass", () => {
    expect(banner(show("product", [product("Citrus Blend Juice", "Water, grapefruit juice concentrate.")]))).toContain('class="stamp"');
    expect(banner(show("product", [product("Dry Salami", "Pork, salt, spices.")]))).toContain('class="stamp"');
    for (const html of [show("product", [product("Plain Crackers", "Wheat flour, canola oil, salt.")]), show("product", [product("Mystery Snack", "")])]) expect(html).not.toContain("stamp");
  });
  test("says Ask or check first", () => {
    const html = show("product", [product("Dry Salami", "Pork, salt, spices.")]);
    expect(banner(html)).toContain("verdict--check");
    expect(words(html)).toBe("Ask or check first");
  });
  test("No flags found is gray, and the line under it says that never means safe", () => {
    const html = show("product", [product("Plain Crackers", "Wheat flour, canola oil, salt.")]);
    expect(banner(html)).toContain("verdict--none");
    expect(words(html)).toBe("No flags found");
    expect(html).toContain("No flags never means safe. A label can&#x27;t show how the food was stored or handled.");
  });
  test("a dish with no flags says what a menu can't show, not a label", () => {
    const html = show("menu", [checkItem({ name: "Baked potato", text: "russet potato, salt" }, rules, tac, "menu")]);
    expect(words(html)).toBe("No flags found");
    expect(html).toContain("No flags never means safe. A menu can&#x27;t show how the food was made, stored or handled.");
  });
  test("a food that wasn't checked never gets an answer", () => {
    expect(words(show("product", [product("Mystery Snack", "")]))).toBe("Not checked yet");
    expect(words(show("menu", [checkItem({ name: "Baked potato", text: "" }, rules, tac, "menu")]))).toBe("Only the name was checked");
  });
  test("the answer isn't said twice", () => {
    const html = show("product", [product("Citrus Blend Juice", "Water, grapefruit juice concentrate.")]);
    expect(html).not.toContain('class="pill');
  });
  test("a menu of several dishes has no one answer: the totals come first, and each keeps its own", () => {
    const html = show("menu", [
      checkItem({ name: "Baked potato", text: "russet potato, salt" }, rules, tac, "menu"),
      checkItem({ name: "Grapefruit salad", text: "grapefruit, mint" }, rules, tac, "menu"),
    ]);
    expect(banner(html)).toBe("");
    expect(html).toContain("pill--avoid");
    expect(html).toContain("pill--none");
    expect(html).toMatch(/<h1[^>]*><span>2 dishes checked<\/span><\/h1>/);
    expect(html).toMatch(/line--avoid"><span class="line__name">Avoid<\/span>.*?<span class="line__value">1<\/span>/);
    expect(html).toContain("No flags never means safe. Tap a dish to see why.");
  });
  test("a dish checked by its name only isn't counted as having no flags", () => {
    const html = show("menu", [checkItem({ name: "Baked potato", text: "" }, rules, tac, "menu"), checkItem({ name: "Grapefruit salad", text: "grapefruit, mint" }, rules, tac, "menu")]);
    expect(html).toMatch(/No flags found<\/span><span[^>]*><\/span><span class="line__value">0<\/span>/);
    expect(html).toMatch(/Only the name was checked<\/span><span[^>]*><\/span><span class="line__value">1<\/span>/);
    expect(html).toContain("Name only");
  });
});

describe("what comes after the answer", () => {
  const inOrder = (html: string, parts: string[]) => {
    const at = parts.map((x) => html.indexOf(x));
    expect(at.every((i) => i > -1), JSON.stringify(at)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  };
  const over = { said: "Read the label.", onFix: () => {}, strips: createElement("div", { id: "strips-probe" }) };
  test("one food: its name, the reasons, how the read went, what the label lists, a way to fix it, recalls, what was checked for, then the picture", () => {
    const html = show("product", [product("Citrus Blend Juice", "Water, grapefruit juice concentrate.")], { ...over, picture: createElement("i", { id: "picture-probe" }) });
    inOrder(html, ["verdict--avoid", "Citrus Blend Juice", 'class="flag ', "Read the label.", "Fix the name or ingredients", "strips-probe", 'id="basis"', "picture-probe"]);
    expect(html.match(/id="basis"/g)).toHaveLength(1);
    expect(html.match(/Fix the name or ingredients/g)).toHaveLength(1);
  });
  test("a photo is printed small beside the food's name, where it is seen without scrolling", () => {
    const html = show("product", [product("Plain Crackers", "Wheat flour.")], { thumb: createElement("i", { id: "thumb-probe" }) });
    inOrder(html, ["verdict--none", "Plain Crackers", "thumb-probe", "What the label lists"]);
  });
  test("the ingredient a flag came from is marked on the printed list, with its word", () => {
    const html = show("product", [product("Citrus Blend Juice", "Water, grapefruit juice concentrate, sugar.")]);
    expect(html).toMatch(/line--avoid"><span class="line__name">grapefruit juice concentrate<\/span>.*?Avoid</);
  });
  test("a menu of several dishes: totals, how it went, the dishes, then a way to fix it and what was checked for", () => {
    const html = show("menu", [
      checkItem({ name: "Baked potato", text: "russet potato, salt" }, rules, tac, "menu"),
      checkItem({ name: "Grapefruit salad", text: "grapefruit, mint" }, rules, tac, "menu"),
    ], over);
    inOrder(html, ["2 dishes checked", "Read the label.", "Baked potato", "Fix the list", "strips-probe", 'id="basis"']);
  });
  test("the line about how it went is for the eye here, because the page's announced line has already said it", () => {
    expect(show("product", [product("Plain Crackers", "Wheat flour.")], over)).toMatch(/<p class="said" aria-hidden="true">Read the label\.<\/p>/);
  });
  test("a made-up food says that it is one", () => {
    expect(show("product", [product("Plain Crackers", "Wheat flour.")], { example: true })).toContain("This is a made-up food, so you can see how a receipt looks.");
    expect(show("product", [product("Plain Crackers", "Wheat flour.")])).not.toContain("made-up");
  });
  test("a plate waiting for its dish name starts with the question, not an answer", () => {
    const meal = createElement("article", { className: "item meal" }, "This looks like");
    const html = show("meal", [], { meal });
    expect(html).not.toContain("verdict");
    inOrder(html, ["This looks like", 'id="basis"']);
  });
  test("a plate never asks for a menu's first dish, because there isn't one", () => {
    const meal = createElement("article", { className: "item meal" }, "This looks like");
    const made = () => {
      throw new Error("there is no menu here");
    };
    expect(() => show("meal", [], { meal, made })).not.toThrow();
  });
});

describe("the answer in words, for someone who can't see it print", () => {
  test("is the same words as the ones printed", () => {
    expect(verdictWords("product", product("Citrus Blend Juice", "Water, grapefruit juice concentrate."), true, true)).toEqual(["Possible recall", "Avoid"]);
    expect(verdictWords("product", product("Plain Crackers", "Wheat flour."), true, false)).toEqual(["No flags found"]);
    expect(verdictWords("product", product("Mystery Snack", ""), true, false)).toEqual(["Not checked yet"]);
  });
});

describe("a possible recall", () => {
  const plain = product("Plain Crackers", "Wheat flour, canola oil, salt.");
  test("stands in for No flags found, because it is the answer then", () => {
    const html = show("product", [plain], { recalled: true });
    expect(words(html)).toBe("Possible recall");
    expect(html).not.toContain(">No flags found<");
  });
  test("comes on top of Avoid, and Avoid stays", () => {
    const html = show("product", [product("Citrus Blend Juice", "Water, grapefruit juice concentrate.")], { recalled: true });
    expect(html.match(/class="verdict /g)).toHaveLength(2);
    expect(html.indexOf("Possible recall")).toBeLessThan(html.indexOf("verdict--avoid"));
  });
  test("is only one that names something like this product, not one that shares its brand", () => {
    const hit = (near: boolean) => ({ source: "FDA" as const, title: "", reason: "", date: "", classification: "", number: "", url: "", codes: "", near });
    expect(recalledFirst([{ source: "FDA", status: "ok", hits: [hit(true)], total: 1 }])).toBe(true);
    expect(recalledFirst([{ source: "FDA", status: "ok", hits: [hit(false)], total: 1 }])).toBe(false);
    expect(recalledFirst([{ source: "FDA", status: "error" }])).toBe(false);
  });
});

describe("a photo of a plate", () => {
  const meal = createElement("article", { className: "item meal" }, "card");
  test("has no banner until the dish is confirmed", () => {
    expect(banner(show("meal", [], { meal }))).toBe("");
  });
  test("with no flags it says a photo can't tell, and never No flags found", () => {
    const html = show("meal", [checkItem({ name: "Baked potato", text: "" }, rules, tac, "meal")], { meal });
    expect(words(html)).toBe("Can&#x27;t tell from a photo");
    expect(html).not.toContain("No flags found");
  });
  test("with flags it says what to do", () => {
    const html = show("meal", [checkItem({ name: "Caesar salad", text: "" }, rules, tac, "meal")], { meal });
    expect(words(html)).toBe("Ask or check first");
  });
});
