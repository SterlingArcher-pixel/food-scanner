import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import Results from "@/components/Results";
import AnswerHead, { verdictWords } from "@/components/Verdict";
import { activeRules, checkItem } from "@/lib/rules/engine";
import { productResult } from "@/lib/scan-apply";
import type { ItemResult, Mode, Profile } from "@/lib/rules/types";
import { recalledFirst } from "@/lib/result-state";

/* The overall answer is the first thing on screen, at the top of the food's card: a shape, words and a color, never a color alone. */

const tac: Profile = { meds: ["tac"], team: "" };
const rules = activeRules(tac);
/** An answer as it is on screen. A plate's card is a stand-in here, so its answer is drawn beside it. */
const show = (mode: Mode, results: ItemResult[], over: object = {}) => {
  const all = { mode, results, profile: tac, rules, ...over };
  return (mode === "meal" ? renderToStaticMarkup(createElement(AnswerHead, all)) : "") + renderToStaticMarkup(createElement(Results, all));
};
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
  test("sits on top of the food's own card, in one piece with its name and photo", () => {
    const html = show("product", [product("Citrus Blend Juice", "Water, grapefruit juice concentrate.")]);
    expect(html).toMatch(/<div class="card"><div class="answer"><h1 class="verdict verdict--avoid[^>]*>.*?<\/h1><\/div><div class="food">/);
  });
  test("is gray for everything that isn't a warning", () => {
    const kind = (html: string) => banner(html).match(/verdict--(avoid|check|none|recall)/)?.[1];
    const plain = product("Plain Crackers", "Wheat flour, canola oil, salt.");
    expect(kind(show("product", [plain]))).toBe("none");
    expect(kind(show("product", [product("Mystery Snack", "")]))).toBe("none");
    expect(kind(show("meal", [checkItem({ name: "Steamed rice", text: "" }, rules, tac, "meal")]))).toBe("none");
    expect(kind(show("product", [plain], { recalled: true }))).toBe("recall");
  });
  test("No flags found has a plain bar, never a tick", () => {
    const html = banner(show("product", [product("Plain Crackers", "Wheat flour, canola oil, salt.")]));
    expect(html).toContain('<path d="M5 12h14"></path></svg>');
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
  test("a menu of several dishes: the worst of it first, then the count, and each dish keeps its own", () => {
    const html = show("menu", [
      checkItem({ name: "Baked potato", text: "russet potato, salt" }, rules, tac, "menu"),
      checkItem({ name: "Grapefruit salad", text: "grapefruit, mint" }, rules, tac, "menu"),
    ]);
    expect(words(html)).toBe("1 dish to avoid");
    expect(banner(html)).toContain("verdict--avoid");
    expect(html).toContain("pill--avoid");
    expect(html).toContain("pill--none");
    expect(html).toMatch(/<h2[^>]*>2 dishes checked<\/h2>/);
    expect(html).toMatch(/<span class="fact__name">Avoid<\/span><span class="fact__value pill pill--avoid">1<\/span>/);
    expect(html).toContain("No flags never means safe. Tap a dish to see why.");
  });
  test("a dish checked by its name only isn't counted as having no flags", () => {
    const html = show("menu", [checkItem({ name: "Baked potato", text: "" }, rules, tac, "menu"), checkItem({ name: "Grapefruit salad", text: "grapefruit, mint" }, rules, tac, "menu")]);
    expect(html).toMatch(/No flags found<\/span><span class="fact__value">0<\/span>/);
    expect(html).toMatch(/Only the name was checked<\/span><span class="fact__value">1<\/span>/);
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
  test("one food: its name, the reasons, how the read went, what the label lists, a way to fix it, recalls, then what was checked for", () => {
    const html = show("product", [product("Citrus Blend Juice", "Water, grapefruit juice concentrate.")], over);
    inOrder(html, ["verdict--avoid", "Citrus Blend Juice", 'class="flag ', "Read the label.", "What the label lists", "Fix the name or ingredients", "strips-probe", 'id="basis"']);
    expect(html.match(/id="basis"/g)).toHaveLength(1);
    expect(html.match(/Fix the name or ingredients/g)).toHaveLength(1);
  });
  test("a photo is small beside the food's name, where it is seen without scrolling", () => {
    const html = show("product", [product("Plain Crackers", "Wheat flour.")], { thumb: createElement("i", { id: "thumb-probe" }) });
    inOrder(html, ["verdict--none", "thumb-probe", "Plain Crackers", "What the label lists"]);
  });
  test("the ingredient a flag came from is marked on the list, with its word", () => {
    const html = show("product", [product("Citrus Blend Juice", "Water, grapefruit juice concentrate, sugar.")]);
    expect(html).toMatch(/<span class="fact__name">grapefruit juice concentrate<\/span><span class="fact__value pill pill--avoid">Avoid</);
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
  test("with no ingredient list, what to do about it is said once", () => {
    const html = show("product", [product("Mystery Snack", "")], { said: "Open Food Facts has this product but no ingredient list. Photograph the label or type the ingredients." });
    expect(html.match(/hotograph the label/g)).toHaveLength(1);
    expect(show("product", [product("Mystery Snack", "")])).toContain("No ingredients on file yet. Add them or photograph the label.");
  });
  test("where the food came from is under its name", () => {
    expect(show("product", [product("Plain Crackers", "Wheat flour.")], { from: "From your photo" })).toMatch(/Plain Crackers<\/span><\/h2><p class="hint">From your photo<\/p>/);
  });
  test("the label's list starts open only when there is no flag to read first", () => {
    const open = (text: string) => /<details class="more" open=""><summary class="row"><span class="row__name">What the label lists/.test(show("product", [product("Snack", text)]));
    expect(open("Wheat flour, canola oil, salt.")).toBe(true);
    expect(open("Water, grapefruit juice concentrate.")).toBe(false);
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

describe("the answer in words, for someone who can't see it", () => {
  test("is the same words as the ones shown", () => {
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
    expect(html.match(/<(?:h1|p) class="verdict /g)).toHaveLength(2);
    expect(html.indexOf("Possible recall")).toBeLessThan(html.indexOf("verdict--avoid"));
  });
  test("puts the recall's details before the flags, because the recall is the first answer", () => {
    const html = show("product", [product("Citrus Blend Juice", "Water, grapefruit juice concentrate.")], { recalled: true, strips: createElement("div", { id: "strips-probe" }) });
    expect(html.indexOf("strips-probe")).toBeLessThan(html.indexOf('class="flag '));
    expect(html.match(/strips-probe/g)).toHaveLength(1);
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
