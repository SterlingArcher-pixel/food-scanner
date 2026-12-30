import { describe, expect, test } from "vitest";
import { BRAND } from "@/lib/brand";
import { bars } from "@/lib/ean";
import { foldLines, ingredientLines } from "@/lib/ingredient-lines";
import { menuAnswer, menuCount } from "@/lib/menu-answer";
import { cropBox } from "@/lib/photo-thumb";
import { activeRules, checkItem } from "@/lib/rules/engine";
import { productResult } from "@/lib/scan-apply";
import type { Profile } from "@/lib/rules/types";

/* The small parts the screens are made of. */

const tac: Profile = { meds: ["tac"], team: "" };
const rules = activeRules(tac);
const flagsOf = (name: string, text: string) => productResult({ brand: "", name, text }, rules, tac).flags;

describe("a barcode drawn as its real bars", () => {
  const modules = (b: { w: number }[]) => b.reduce((n, x) => n + x.w, 0);
  test("a 13-digit code is 95 units wide and starts and ends with the guard bars", () => {
    const b = bars("4006381333931")!;
    expect(modules(b)).toBe(95);
    expect(b.slice(0, 3)).toEqual([{ w: 1, black: true }, { w: 1, black: false }, { w: 1, black: true }]);
    expect(b.slice(-3)).toEqual([{ w: 1, black: true }, { w: 1, black: false }, { w: 1, black: true }]);
  });
  test("a 12-digit US code is drawn with the same bars as its 13-digit form", () => {
    expect(bars("036000291452")).toEqual(bars("0036000291452"));
  });
  test("an 8-digit code is 67 units wide", () => {
    expect(modules(bars("96385074")!)).toBe(67);
  });
  test("a code it can't draw gives nothing, so the number is shown alone", () => {
    expect(bars("12345")).toBeNull();
    expect(bars("abc")).toBeNull();
    expect(bars("10012345678902")).toBeNull();
  });
});

describe("the small copy of the person's own photo", () => {
  test("a tall photo keeps its middle, so it doesn't fill the screen", () => {
    expect(cropBox(3000, 4000)).toEqual({ x: 0, y: 500, w: 3000, h: 3000 });
  });
  test("a wide photo stays as it is, up to twice as wide as it is tall", () => {
    expect(cropBox(4000, 3000)).toEqual({ x: 0, y: 0, w: 4000, h: 3000 });
    expect(cropBox(9000, 3000)).toEqual({ x: 1500, y: 0, w: 6000, h: 3000 });
  });
});

describe("the answer on a whole menu", () => {
  const dish = (name: string, text: string) => checkItem({ name, text }, rules, tac, "menu");
  const potato = dish("Baked potato", "russet potato, salt");
  const fruit = dish("Grapefruit salad", "grapefruit, mint");
  const tuna = dish("Hamachi crudo", "raw yellowtail, lemon");
  const bare = dish("Baked potato", "");
  test("is the worst thing on it, with how many", () => {
    expect(menuAnswer([potato, fruit])).toEqual({ kind: "avoid", words: "1 dish to avoid" });
    expect(menuAnswer([fruit, fruit, potato])).toEqual({ kind: "avoid", words: "2 dishes to avoid" });
  });
  test("with nothing to avoid it says how many to ask about", () => {
    const salami = dish("Salami plate", "dry salami, bread");
    expect(salami.verdict).toBe("check");
    expect(menuAnswer([salami, potato])).toEqual({ kind: "check", words: "1 dish to ask about" });
  });
  test("never says there are no flags on a menu when some dishes were checked by name only", () => {
    expect(menuAnswer([potato, potato]).words).toBe("No flags found");
    expect(menuAnswer([potato, bare]).words).toBe("No flags found on 1 of 2");
    expect(menuAnswer([bare, bare]).words).toBe("Only the names were checked");
    expect(menuCount([potato, bare, fruit])).toEqual({ avoid: 1, check: 0, none: 1, unchecked: 1 });
  });
  test("a raw fish dish counts toward one of the two warnings, not toward no flags", () => {
    expect(menuAnswer([tuna, potato]).kind).not.toBe("none");
  });
});

describe("what's in it, one line to an ingredient", () => {
  const text = "Filtered water, orange juice concentrate, grapefruit juice concentrate, natural flavors (lemon, lime), ascorbic acid (vitamin C). Pasteurized.";
  const lines = ingredientLines(text, flagsOf("Citrus juice", text));
  test("a list is split at its commas, and what is in brackets stays with its ingredient", () => {
    expect(lines.map((l) => l.text)).toEqual(["Filtered water", "orange juice concentrate", "grapefruit juice concentrate", "natural flavors (lemon, lime)", "ascorbic acid (vitamin C)", "Pasteurized"]);
  });
  test("the line a flag came from carries the flag's word, and no other line says anything", () => {
    expect(lines.filter((l) => l.level).map((l) => [l.text, l.level])).toEqual([["grapefruit juice concentrate", "avoid"]]);
  });
  test("the words Ingredients and Contains at the start aren't ingredients", () => {
    expect(ingredientLines("Ingredients: oats, honey", []).map((l) => l.text)).toEqual(["oats", "honey"]);
  });
  test("nothing to split gives no lines", () => {
    expect(ingredientLines("  ", [])).toEqual([]);
  });
  test("a long list folds, a flagged line never does, and the fold says how many it hides", () => {
    const long = [...Array.from({ length: 20 }, (_, i) => `item ${String.fromCharCode(97 + i)}`), "grapefruit juice"].join(", ");
    const { shown, hidden } = foldLines(ingredientLines(long, flagsOf("Punch", long)));
    expect(shown).toHaveLength(9);
    expect(shown[8]).toMatchObject({ text: "grapefruit juice", level: "avoid" });
    expect(hidden).toHaveLength(12);
  });
  test("two lines over the limit aren't worth folding", () => {
    const ten = Array.from({ length: 10 }, (_, i) => `item ${String.fromCharCode(97 + i)}`).join(", ");
    expect(foldLines(ingredientLines(ten, [])).hidden).toEqual([]);
  });
});

test("the name and its lines are in one place", () => {
  expect(BRAND).toEqual({ name: "Transplant Food Scan", line: "A food checker for people on transplant medicines" });
});
