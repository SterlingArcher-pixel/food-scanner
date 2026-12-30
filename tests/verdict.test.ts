import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import Results from "@/components/Results";
import { activeRules, checkItem } from "@/lib/rules/engine";
import { productResult } from "@/lib/scan-apply";
import type { ItemResult, Mode, Profile } from "@/lib/rules/types";
import { recalledFirst } from "@/lib/result-state";

/* The overall answer on one food is a banner at the top of the paper: a shape, a word and a color, never a color alone. */

const tac: Profile = { meds: ["tac"], team: "" };
const rules = activeRules(tac);
const show = (mode: Mode, results: ItemResult[], over: object = {}) => renderToStaticMarkup(createElement(Results, { mode, results, profile: tac, rules, ...over }));
const product = (name: string, text: string) => productResult({ brand: "", name, text }, rules, tac);
const banner = (html: string) => html.match(/<p class="verdict[^>]*>.*?<\/p>/)?.[0] ?? "";
const words = (html: string) => banner(html).replace(/<svg.*?<\/svg>/g, "").replace(/<[^>]*>/g, "");

describe("the answer banner", () => {
  test("says Avoid, with its own shape", () => {
    const html = show("product", [product("Citrus Blend Juice", "Water, grapefruit juice concentrate. Pasteurized.")]);
    expect(banner(html)).toContain("verdict--avoid");
    expect(banner(html)).toContain("<svg");
    expect(words(html)).toBe("Avoid");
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
  test("a menu of several dishes has no one answer, so each keeps its own and there is no banner", () => {
    const html = show("menu", [
      checkItem({ name: "Baked potato", text: "russet potato, salt" }, rules, tac, "menu"),
      checkItem({ name: "Grapefruit salad", text: "grapefruit, mint" }, rules, tac, "menu"),
    ]);
    expect(banner(html)).toBe("");
    expect(html).toContain("pill--avoid");
    expect(html).toContain("pill--none");
  });
});

describe("what comes after the answer", () => {
  const inOrder = (html: string, parts: string[]) => {
    const at = parts.map((x) => html.indexOf(x));
    expect(at.every((i) => i > -1), JSON.stringify(at)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  };
  const over = { said: "Read the label.", onFix: () => {}, strips: createElement("div", { id: "strips-probe" }) };
  test("one food: how the read went, the food's name, a way to fix it, the flags, recalls, then what was checked for", () => {
    const html = show("product", [product("Citrus Blend Juice", "Water, grapefruit juice concentrate.")], over);
    inOrder(html, ["verdict--avoid", "Read the label.", "Citrus Blend Juice", "Fix the name or ingredients", 'class="flag ', "strips-probe", 'id="basis"']);
    expect(html.match(/id="basis"/g)).toHaveLength(1);
    expect(html.match(/Fix the name or ingredients/g)).toHaveLength(1);
  });
  test("a menu of several dishes: how it went, what was checked for and the tools come before the list", () => {
    const html = show("menu", [
      checkItem({ name: "Baked potato", text: "russet potato, salt" }, rules, tac, "menu"),
      checkItem({ name: "Grapefruit salad", text: "grapefruit, mint" }, rules, tac, "menu"),
    ], over);
    inOrder(html, ["Read the label.", 'id="basis"', "Fix the list", "Baked potato"]);
  });
  test("the line about how it went is for the eye here, because the page's announced line has already said it", () => {
    expect(show("product", [product("Plain Crackers", "Wheat flour.")], over)).toMatch(/<p class="status" aria-hidden="true">Read the label\.<\/p>/);
  });
  test("a plate waiting for its dish name starts with the question, not a heading that says Results", () => {
    const meal = createElement("article", { className: "item meal" }, "This looks like");
    const html = show("meal", [], { meal });
    expect(html).toMatch(/<h2 id="h-results" class="sr">/);
    inOrder(html, ["This looks like", 'id="basis"']);
  });
});

describe("an answer that is still up when the next read has failed", () => {
  const r = product("Citrus Blend Juice", "Water, grapefruit juice concentrate.");
  test("is called the last answer before anything else, so it isn't taken for the new food's", () => {
    const html = show("product", [r], { old: true });
    expect(html.indexOf("This is your last answer.")).toBeGreaterThan(-1);
    expect(html.indexOf("This is your last answer.")).toBeLessThan(html.indexOf("verdict--avoid"));
  });
  test("and nothing is said about it otherwise", () => {
    expect(show("product", [r])).not.toContain("last answer");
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
