import { describe, expect, test } from "vitest";
import { BRAND } from "@/lib/brand";
import { dither, DOTS } from "@/lib/dither";
import { bars } from "@/lib/ean";
import { foldLines, receiptLines } from "@/lib/receipt-lines";
import { activeRules } from "@/lib/rules/engine";
import { productResult } from "@/lib/scan-apply";
import type { Profile } from "@/lib/rules/types";

/* The parts the receipt is made of (29 December 2026). */

const tac: Profile = { meds: ["tac"], team: "" };
const rules = activeRules(tac);
const flagsOf = (name: string, text: string) => productResult({ brand: "", name, text }, rules, tac).flags;

describe("a barcode printed as its real bars", () => {
  const modules = (b: { w: number }[]) => b.reduce((n, x) => n + x.w, 0);
  test("a 13-digit code is 95 units wide and starts and ends with the guard bars", () => {
    const b = bars("4006381333931")!;
    expect(modules(b)).toBe(95);
    expect(b.slice(0, 3)).toEqual([{ w: 1, black: true }, { w: 1, black: false }, { w: 1, black: true }]);
    expect(b.slice(-3)).toEqual([{ w: 1, black: true }, { w: 1, black: false }, { w: 1, black: true }]);
  });
  test("a 12-digit US code prints as the same bars as its 13-digit form", () => {
    expect(bars("036000291452")).toEqual(bars("0036000291452"));
  });
  test("an 8-digit code is 67 units wide", () => {
    expect(modules(bars("96385074")!)).toBe(67);
  });
  test("a code it can't draw gives nothing, so the number is printed alone", () => {
    expect(bars("12345")).toBeNull();
    expect(bars("abc")).toBeNull();
    expect(bars("10012345678902")).toBeNull();
  });
});

describe("a photo printed as black dots", () => {
  const flat = (v: number, w: number, h: number) => new Uint8ClampedArray(w * h).fill(v);
  const share = (d: Uint8Array) => d.reduce((n, x) => n + x, 0) / d.length;
  test("white stays blank and black fills in", () => {
    expect(share(dither(flat(255, 40, 40), 40, 40))).toBe(0);
    expect(share(dither(flat(0, 40, 40), 40, 40))).toBe(1);
  });
  test("a middle gray is some dots and some paper", () => {
    const s = share(dither(flat(120, 60, 60), 60, 60));
    expect(s).toBeGreaterThan(0.3);
    expect(s).toBeLessThan(0.8);
  });
  test("a darker patch gets more dots than a lighter one", () => {
    expect(share(dither(flat(80, 60, 60), 60, 60))).toBeGreaterThan(share(dither(flat(180, 60, 60), 60, 60)));
  });
  test("it is as wide as a real receipt printer's head", () => {
    expect(DOTS).toBe(384);
  });
});

describe("what's in it, one line to an ingredient", () => {
  const text = "Filtered water, orange juice concentrate, grapefruit juice concentrate, natural flavors (lemon, lime), ascorbic acid (vitamin C). Pasteurized.";
  const lines = receiptLines(text, flagsOf("Citrus juice", text));
  test("a list is split at its commas, and what is in brackets stays with its ingredient", () => {
    expect(lines.map((l) => l.text)).toEqual(["Filtered water", "orange juice concentrate", "grapefruit juice concentrate", "natural flavors (lemon, lime)", "ascorbic acid (vitamin C)", "Pasteurized"]);
  });
  test("the line a flag came from carries the flag's word, and no other line says anything", () => {
    expect(lines.filter((l) => l.level).map((l) => [l.text, l.level])).toEqual([["grapefruit juice concentrate", "avoid"]]);
  });
  test("the words Ingredients and Contains at the start aren't ingredients", () => {
    expect(receiptLines("Ingredients: oats, honey", []).map((l) => l.text)).toEqual(["oats", "honey"]);
  });
  test("nothing to split gives no lines", () => {
    expect(receiptLines("  ", [])).toEqual([]);
  });
  test("a long list folds, a flagged line never does, and the fold says how many it hides", () => {
    const long = [...Array.from({ length: 20 }, (_, i) => `item ${String.fromCharCode(97 + i)}`), "grapefruit juice"].join(", ");
    const { shown, hidden } = foldLines(receiptLines(long, flagsOf("Punch", long)));
    expect(shown).toHaveLength(9);
    expect(shown[8]).toMatchObject({ text: "grapefruit juice", level: "avoid" });
    expect(hidden).toHaveLength(12);
  });
  test("two lines over the limit aren't worth folding", () => {
    const ten = Array.from({ length: 10 }, (_, i) => `item ${String.fromCharCode(97 + i)}`).join(", ");
    expect(foldLines(receiptLines(ten, [])).hidden).toEqual([]);
  });
});

test("the name and its lines are in one place", () => {
  expect(BRAND).toEqual({ name: "Bitemized", line: "A food checker for people on transplant medicines", slogan: "Every bite, itemized." });
});
