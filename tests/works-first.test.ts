/* What a check of the live site on 23 December 2026 turned up: recall warnings for other products, barcodes that can't be real, and an answer left off screen. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import RecallStrip from "@/components/RecallStrip";
import Results from "@/components/Results";
import { candidateCodes, normalizeCode } from "@/lib/product";
import { recallHeadline } from "@/lib/recalls/headline";
import { matchFda, type FdaRecord } from "@/lib/recalls/fda";
import { parseFsis, trimFsis } from "@/lib/recalls/fsis";
import type { SourceResult } from "@/lib/recalls/match";

const NOW = Date.parse("2026-12-23T12:00:00Z");
const rec = (description: string, date: string, firm = "", number = description.slice(0, 12)): FdaRecord => ({
  description, firm, date, number, reason: "", codes: "", classification: "Class II",
});
const near = (brand: string, name: string, r: FdaRecord) => matchFda([r], { brand, name }, NOW).hits.map((h) => h.near);

describe("recalls that name the brand but not the product", () => {
  test("a Coke is not a close match for Minute Maid or for a 2018 Diet Coke", () => {
    const coke = { brand: "Coca-Cola", name: "Coca cola can cokes LG" };
    const list = [
      rec("Minute Maid Zero Sugar Lemonade 12 cans carton CANNED UNDER THE AUTHORITY OF THE COCA-COLA COMPANY", "2024-09-10"),
      rec("NO SUGAR NO CALORIES Diet Coke 12 FL OZ (355 mL) THE COCA-COLA COMPANY", "2018-09-12"),
    ];
    expect(matchFda(list, coke, NOW).hits.some((h) => h.near)).toBe(false);
    expect(near("Coca-Cola", "Coca-Cola Classic", list[0])).toEqual([false]);
  });
  test("one everyday food word in common is not close: Kraft macaroni and a bagel sandwich with cheese", () => {
    expect(near("Kraft", "Macaroni & Cheese Dinner", rec("French Toast Bagel with Sausage, Bacon, Egg and Cheese. Contains Kraft cheese", "2026-10-31"))).toEqual([false]);
  });
  test("the product's own word, or all of its words, is close", () => {
    expect(near("Frigo", "Whole Milk Ricotta Cheese", rec("Frigo brand Ricotta, 15 oz", "2026-06-01"))).toEqual([true]);
    expect(near("Kraft", "Cheese", rec("Kraft American cheese slices", "2026-06-01"))).toEqual([true]);
    expect(near("Acme", "Chicken Salad", rec("Acme chicken salad 12 oz tub", "2026-11-01"))).toEqual([true]);
    expect(near("", "Enoki Mushrooms", rec("Enoki mushrooms 200g", "2026-11-01"))).toEqual([true]);
  });
  test("a long-dated product stays close for five years, and an undated recall always does", () => {
    expect(near("Acme", "Canned Peaches", rec("Acme peaches", "2022-02-01"))).toEqual([true]);
    expect(near("Acme", "Canned Peaches", rec("Acme peaches", "2021-02-01"))).toEqual([false]);
    expect(near("Acme", "Canned Peaches", rec("Acme peaches", ""))).toEqual([true]);
  });
  test("close matches come first, and nothing that matched is dropped from the count", () => {
    const r = matchFda([rec("Acme cheese dip", "2026-12-01"), rec("Acme peaches", "2025-01-01")], { brand: "Acme", name: "Peaches & Cheese Plate" }, NOW);
    expect(r.hits.map((h) => h.title)).toEqual(["Acme peaches", "Acme cheese dip"]);
    expect(r.total).toBe(2);
  });
});

/* USDA recall 026-2026 as published on 17 October 2026: about 1.58 million pounds, with the products listed only in a PDF. */
const kayem = trimFsis([{
  field_title: "Kayem Foods Inc. Recalls Meat and Poultry Products Due to Possible Temperature Abuse",
  field_product_items: ["Full product list available in PDF format - Various RTE meat and poultry products bearing \u201cEST. M/P 7839\u201d inside the USDA mark of inspection."],
  field_summary: "Kayem Foods Inc., a Chelsea, Mass. establishment, is recalling approximately 1,584,361 pounds of ready-to-eat (RTE) meat and poultry products.",
  field_establishment: ["Kayem Foods Inc."], field_recall_date: "2026-10-17", field_recall_number: "026-2026", field_recall_type: "Active Recall",
  field_recall_classification: "Class II", field_recall_reason: ["Product Contamination"], field_archive_recall: "False", field_active_notice: "False", langcode: "English",
  field_recall_url: "http://www.fsis.usda.gov/recalls-alerts/kayem-foods",
}]);

describe("a USDA recall whose products are only in a PDF", () => {
  test("the firm's own brand gets a warning, though the product isn't named", () => {
    const r = parseFsis(kayem, { brand: "Kayem", name: "Beef Franks" }, NOW);
    expect(r.hits.map((h) => [h.near, h.unlisted])).toEqual([[true, true]]);
  });
  test("other meat and poultry products are pointed to it, because the firm may sell under other brands", () => {
    for (const name of ["Chicken Sausage Sweet Apple", "Oven Roasted Turkey", "Hot Dogs", "Uncured Salami"])
      expect(parseFsis(kayem, { brand: "Some Brand", name }, NOW).hits.map((h) => [h.near, h.unlisted]), name).toEqual([[false, true]]);
  });
  test("a food that isn't meat or poultry is left alone", () => {
    for (const name of ["Cool Ranch Tortilla Chips", "Greek Yogurt", "Graham Crackers", "Champagne Vinegar"])
      expect(parseFsis(kayem, { brand: "Some Brand", name }, NOW).total, name).toBe(0);
  });
  test("the screen says the list is in a PDF and to open the notice", () => {
    const usda: SourceResult = { source: "USDA", status: "ok", ...parseFsis(kayem, { brand: "Kayem", name: "Beef Franks" }, NOW) };
    const html = renderToStaticMarkup(createElement(RecallStrip, { state: { status: "done", checkedAt: "2026-12-23T12:00:00Z", results: [usda] }, time: "3:10 PM", checkable: true, onCheck: () => {} }));
    expect(html).toContain("USDA lists the products only in a PDF. Open the notice to see if yours is on it.");
    expect(html).not.toContain("Compare the lot codes");   // there are none to compare
  });
});

const hit = (n: boolean, title = "Minute Maid Lemonade") => ({ source: "FDA" as const, title, reason: "", date: "2024-09-10", classification: "Class II", number: "F-1", url: "https://www.fda.gov/", codes: "", near: n });
const fda = (hits: ReturnType<typeof hit>[], total = hits.length): SourceResult => ({ source: "FDA", status: "ok", hits, total });
const usda0: SourceResult = { source: "USDA", status: "ok", hits: [], total: 0 };

describe("how they are worded", () => {
  test("related recalls are named without a warning, and never as nothing found", () => {
    const line = recallHeadline([fda([hit(false)], 4), usda0], "3:10 PM");
    expect(line).toEqual({ kind: "related", text: "No close match as of 3:10 PM. 4 open recalls look related." });
    expect(recallHeadline([fda([hit(false)]), usda0], "3:10 PM").text).toBe("No close match as of 3:10 PM. 1 open recall looks related.");
    expect(recallHeadline([fda([hit(false)]), { source: "USDA", status: "error" }], "3:10 PM").text).toBe(
      "No close match in the FDA list as of 3:10 PM. 1 open recall looks related. Couldn't check USDA right now.",
    );
    expect(recallHeadline([fda([hit(false), hit(true)]), usda0], "3:10 PM").text).toBe("Possible recall match as of 3:10 PM");
  });
  const strip = (results: SourceResult[]) =>
    renderToStaticMarkup(createElement(RecallStrip, { state: { status: "done", checkedAt: "2026-12-23T12:00:00Z", results }, time: "3:10 PM", checkable: true, onCheck: () => {} }));
  test("related recalls are folded away but still there to open", () => {
    const html = strip([fda([hit(false)]), usda0]);
    expect(html).toContain("strip--related");
    expect(html).toMatch(/<details[^>]*>[\s\S]*Minute Maid Lemonade[\s\S]*<\/details>/);
  });
  test("a close match stays open on the screen, with any related ones folded under it", () => {
    const html = strip([fda([hit(true, "Acme peaches"), hit(false)]), usda0]);
    expect(html).toContain("strip--match");
    expect(html.indexOf("Acme peaches")).toBeLessThan(html.indexOf("<details"));
    expect(html.indexOf("Minute Maid Lemonade")).toBeGreaterThan(html.indexOf("<details"));
  });
});

describe("barcodes that can't be real", () => {
  test("a mistyped digit is caught by the check digit", () => {
    expect(normalizeCode("028400090896")).toBe("028400090896");
    expect(normalizeCode("028400090897")).toBeNull();
    expect(normalizeCode("028400080896")).toBeNull();
    expect(normalizeCode("3017620422003")).toBe("3017620422003");
    expect(normalizeCode("3017620422004")).toBeNull();
  });
  test("a row of one repeated digit is not a product", () => {
    expect(normalizeCode("000000000000")).toBeNull();
    expect(normalizeCode("00000000")).toBeNull();
  });
  test("short codes on cans and gum pass, both kinds of 8-digit code", () => {
    for (const c of ["04963406", "04904500", "02289902", "07831504", "96385074"]) expect(normalizeCode(c), c).toBe(c);
    expect(normalizeCode("04963407")).toBeNull();
  });
  test("a short UPC is also looked up by its full 12 digits", () => {
    expect(candidateCodes("04963406")).toEqual(["04963406", "049000006346", "0049000006346"]);
    expect(candidateCodes("96385074")).toEqual(["96385074"]);
  });
});

test("the results can be scrolled to", () => {
  const html = renderToStaticMarkup(createElement(Results, { mode: "product", results: [], profile: { meds: [], team: "" }, rules: [] }));
  expect(html).toMatch(/<section[^>]*id="results"/);
});
