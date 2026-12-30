/* 30 December 2026: a barcode printed in a recall is matched, and an ingredient list no longer raises a recall banner. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import RecallStrip, { RecallDetails } from "@/components/RecallStrip";
import { addToKitchen, kitchenState, parseKitchen } from "@/lib/kitchen";
import { recheckKitchen } from "@/lib/kitchen-recalls";
import { createRecallStore } from "@/lib/kitchen-store";
import { codeKey, printedCodes } from "@/lib/recalls/codes";
import { readBatchBody, recallBatch } from "@/lib/recalls/batch";
import { matchFda, trimFda, type FdaRecord } from "@/lib/recalls/fda";
import { parseFsis, trimFsis } from "@/lib/recalls/fsis";
import { recallHeadline } from "@/lib/recalls/headline";
import { canCheck } from "@/lib/recalls/match";
import { scanToProduct } from "@/lib/scan-apply";

const NOW = Date.parse("2026-12-30T12:00:00Z");
/** Through the same reader the live list goes through. */
const fda = (...rows: { d: string; firm?: string; codes?: string; date?: string; n?: string }[]): FdaRecord[] =>
  trimFda({
    meta: { results: { total: rows.length } },
    results: rows.map((r, i) => ({ product_description: r.d, recalling_firm: r.firm ?? "", code_info: r.codes ?? "", recall_initiation_date: r.date ?? "20261001", recall_number: r.n ?? "F-" + i, reason_for_recall: "Listeria", classification: "Class II" })),
  }).records;
const near = (name: string, list: FdaRecord[], brand = "", code?: string) => matchFda(list, { brand, name, ...(code ? { code } : {}) }, NOW).hits.map((h) => h.near);

const PICO = { d: "Pico De Gallo Mild. Ingredients: Tomato, Yellow Onion, Cilantro, Salt. Net Wt: 10 oz. Keep Refrigerated. Distributed By: Taylor Farms Inc. UPC: 030223075097", firm: "Taylor Fresh Foods Inc" };

describe("barcodes printed in a recall", () => {
  test.each([
    ["UPC: 030223075097", "030223075097"],
    ["UPC 0 71828 00211 8 The label", "071828002118"],
    ["UPC 7-27242-00334-6 Tio Francisco 12 oz. UPC 7-27242-12332-7", "727242123327"],
    ["Pico Medium - 14 oz 639123880093 Pico Classic Mild - 14 oz 639123880116", "639123880116"],
    ["Product of China UPC: 6908791000084", "6908791000084"],
    ["0 71828 00211 8 12 oz jar", "071828002118"],
    ["UPC 00977654. Resealable Bag", "00977654"],
  ])("%s", (text, code) => expect(printedCodes(text)).toContain(codeKey(code)));

  test("a number with a wrong last digit, a phone number, a date and a lot number are not barcodes", () => {
    for (const t of ["UPC 030223075098", "Call 1-800-555-0199", "Best by 12/05/2026", "Lot 20261105", "Item 010851"]) expect(printedCodes(t), t).toEqual([]);
  });
  test("a scanned code reads the same with or without its leading zeros, and in its short form", () => {
    expect(codeKey("030223075097")).toBe(codeKey("0030223075097"));
    expect(codeKey("04963406")).toBe(codeKey("049000006346"));
    expect(codeKey("not a code")).toBe("");
  });

  test("a scanned product whose barcode is in a recall is a close match, whatever it is called", () => {
    const list = fda(PICO, { d: "Pico de gallo burrito kit" });
    expect(matchFda(list, { brand: "Whole Foods Market", name: "Pico" }, NOW).total).toBe(0);
    const r = matchFda(list, { brand: "Whole Foods Market", name: "Pico", code: "030223075097" }, NOW);
    expect(r.hits.map((h) => [h.near, h.barcode])).toEqual([[true, true]]);
  });
  test("it is found past the part of the record that is kept for the screen", () => {
    const long = fda({ d: "Assorted dips", codes: "Lot 1; ".repeat(200) + "UPC 030223075097" });
    expect(near("Salsa verde", long, "Acme", "030223075097")).toEqual([true]);
  });
  test("it comes before every match on words", () => {
    const list = fda({ d: "Acme Peaches", n: "words", date: "20261201" }, { d: "Peaches in syrup UPC 030223075097", n: "code", date: "20250101" });
    expect(matchFda(list, { brand: "Acme", name: "Peaches", code: "030223075097" }, NOW).hits[0].number).toBe("code");
  });
  test("a different barcode takes nothing away: the words still count", () => {
    expect(near("Peaches", fda({ d: "Acme Peaches UPC 030223075097" }), "Acme", "071828002118")).toEqual([true]);
  });
  test("a recall more than five years old is listed and not a banner", () => {
    expect(near("Pico", fda({ ...PICO, date: "20190301" }), "Whole Foods Market", "030223075097")).toEqual([false]);
  });
  test("USDA's list is read the same way", () => {
    const list = trimFsis([{ field_title: "Firm Recalls Chicken Bites", field_product_items: ["12-oz. bags of CRISPY BITES, UPC 030223075097"], field_recall_date: "2026-11-01", field_recall_type: "Active Recall", field_archive_recall: "False", langcode: "English" }]);
    expect(parseFsis(list, { brand: "Store Brand", name: "Golden Nuggets", code: "030223075097" }, NOW).hits.map((h) => [h.near, h.barcode])).toEqual([[true, true]]);
  });
});

describe("the card for a barcode match", () => {
  const hit = matchFda(fda(PICO), { brand: "Whole Foods Market", name: "Pico", code: "030223075097" }, NOW).hits;
  const results = [{ source: "FDA" as const, status: "ok" as const, hits: hit, total: 1 }, { source: "USDA" as const, status: "ok" as const, hits: [], total: 0 }];
  test("says the barcode is in an open recall, and that the lot decides", () => {
    expect(recallHeadline(results, "9 AM")).toEqual({ kind: "match", text: "This barcode is printed in an open recall, as of 9 AM" });
    const html = renderToStaticMarkup(createElement(RecallDetails, { results }));
    expect(html).toContain("A recall often covers only some lots.");
    expect(html).toContain("Compare the lot codes and dates above with your package.");
    expect(html).not.toContain("the brand and product words appear");
  });
  test("a match on words still says possible", () => {
    const words = matchFda(fda({ d: "Acme Peaches" }), { brand: "Acme", name: "Peaches" }, NOW).hits;
    expect(recallHeadline([{ source: "FDA", status: "ok", hits: words, total: 1 }], "9 AM").text).toBe("Possible recall match as of 9 AM");
  });
  test("a name too thin to match says so without claiming that nothing was looked at", () => {
    const html = renderToStaticMarkup(createElement(RecallStrip, { state: { status: "idle" }, time: "", checkable: false, onCheck: () => {} }));
    expect(html).toContain("Add the brand or a fuller product name to check recalls.");
    expect(html).not.toContain("aren&#x27;t keyed by barcode");
  });
});

describe("words in an ingredient list", () => {
  test("don't raise a banner for a product with no brand", () => {
    expect(near("Fresh Apple Juice", fda({ d: "Weis (Fresh From the Orchard) Pasteurized Apple Cider, Contains 100% Juice, the product comes in the following sizes: Pints" }))).toEqual([false]);
    expect(near("Fresh Apple Juice", fda({ d: "SPROUT ORGANICS Sweet Potato, Apple & Spinach NET WT. 3.5 OZ INGREDIENTS: ORGANIC SWEET POTATOES, ORGANIC APPLES, WATER, ORGANIC LEMON JUICE. Dist. by Sprout Foods" }))).toEqual([false]);
    expect(near("Cayenne Pepper", fda({ d: "Spicy Pimento Cheese Dip. Ingredients: Sharp Cheddar Cheese, Piquillo Peppers, Cayenne Pepper, Salt. Net Wt: 8 oz." }))).toEqual([false]);
    expect(near("Parmesan Cheese", fda({ d: "Roasted Garlic Pesto ARMANINO Brand INGREDIENTS: Roasted Garlic, Canola Oil, Parmesan Cheese (pasteurized milk)" }))).toEqual([false]);
  });
  test("nor for one with a brand", () => {
    expect(near("Granola with Almonds", fda({ d: "Acme Trail Bars. Ingredients: granola, almonds, honey. Net Wt 6 oz" }), "Acme")).toEqual([false]);
  });
  test("wild caught, pure and blend don't name a product: sardines and a tuna recall from the same firm", () => {
    const tuna = fda({ d: "HEB branded Solid White Albacore Tuna in water; Wild Caught; NET WT. 5 OZ", firm: "Chicken of the Sea; Thai Union" });
    expect(near("Wild-Caught Sardines in Water", tuna, "Chicken of the Sea")).toEqual([false]);
    expect(near("Solid White Albacore Tuna", tuna, "Chicken of the Sea")).toEqual([true]);
  });
  test("the same foods are close when the recall is for them", () => {
    expect(near("Fresh Apple Juice", fda({ d: "Zeigler Apple Juice 64 oz. Ingredients: water, apple juice concentrate" }))).toEqual([true]);
    expect(near("Cayenne Pepper", fda({ d: "Ground Cayenne Pepper 2 oz jar" }))).toEqual([true]);
  });
  test("a second product named after an ingredient list still counts", () => {
    expect(near("Guacamole Chunky", fda({ d: "Pico Combo. Ingredients: tomato, onion. UPC 639123880574 Guacamole Chunky Medium - 14 oz" }))).toEqual([true]);
  });
  test("they are still counted as related, never dropped", () => {
    expect(matchFda(fda({ d: "Weis Pasteurized Apple Cider, Contains 100% Juice" }), { brand: "", name: "Fresh Apple Juice" }, NOW).total).toBe(1);
  });
  test("two everyday words don't make a dish and a recall the same", () => {
    expect(near("Roasted tomato and garlic pasta", fda({ d: "Roasted Tomato Garlic Hummus 8 oz" }))).toEqual([false]);
    expect(near("Salty Caramel Ice Cream", fda({ d: "Loard's Caramel Apple Ice Cream - 32 oz" }))).toEqual([false]);
  });
});

describe("the barcode travels with the product", () => {
  test("to the saved list, checked, and only when it is a real one", () => {
    const made = addToKitchen([], { brand: "Acme", name: "Pico", text: "", code: "030223075097" }, "t").items;
    expect(parseKitchen(JSON.stringify(made))[0].code).toBe("030223075097");
    expect(parseKitchen(JSON.stringify([{ ...made[0], code: "123" }]))[0].code).toBeUndefined();
  });
  test("an item saved before this can take one on, and typing the same food again doesn't lose it", () => {
    const before = addToKitchen([], { brand: "Acme", name: "Pico", text: "" }, "t").items;
    expect(kitchenState(before, { brand: "Acme", name: "Pico", text: "", code: "030223075097" })).toBe("differs");
    const after = addToKitchen(before, { brand: "Acme", name: "Pico", text: "", code: "030223075097" }, "t").items;
    expect(kitchenState(after, { brand: "Acme", name: "Pico", text: "" })).toBe("same");
    expect(addToKitchen(after, { brand: "Acme", name: "Pico", text: "new" }, "t").items[0].code).toBe("030223075097");
  });
  test("to the server for the whole list, and nothing else goes with it", async () => {
    const items = addToKitchen([], { brand: "Acme", name: "Pico", text: "secret list", code: "030223075097" }, "t").items;
    const sent: unknown[] = [];
    await recheckKitchen(items, { post: async (refs) => (sent.push(refs), { checkedAt: "", items: [] }), readers: { fda: () => Promise.reject(new Error("off")), usda: () => Promise.reject(new Error("off")) } });
    expect(sent).toEqual([[{ brand: "Acme", name: "Pico", code: "030223075097" }]]);
    expect(readBatchBody({ items: [{ brand: "Acme", name: "Pico", code: "030223075097", meds: ["tac"] }, { brand: "", name: "x", code: "junk" }] })).toEqual({ items: [{ brand: "Acme", name: "Pico", code: "030223075097" }, { brand: "", name: "x" }] });
  });
  test("a saved food that gains a barcode is asked about again at once", async () => {
    let runs = 0;
    const done = { status: "ok" as const, results: [{ source: "FDA" as const, status: "ok" as const, hits: [], total: 0 }, { source: "USDA" as const, status: "ok" as const, hits: [], total: 0 }] };
    const s = createRecallStore(async (list) => (runs++, { checkedAt: "", byId: Object.fromEntries(list.map((i) => [i.id, done])) }), () => 0);
    const plain = addToKitchen([], { brand: "Acme", name: "Pico", text: "" }, "t").items;
    const coded = addToKitchen(plain, { brand: "Acme", name: "Pico", text: "", code: "030223075097" }, "t").items;
    for (const list of [plain, plain, coded, coded]) {
      s.checkIfDue(list);
      await new Promise((r) => setTimeout(r));
    }
    expect(runs).toBe(2);
  });
  test("a one-word product with a barcode is checked by it, and still isn't called clear", async () => {
    const lipo = { brand: "", name: "Lipodrene", code: "030223075097" };
    expect(canCheck(lipo)).toBe(true);
    expect(canCheck({ brand: "", name: "Lipodrene" })).toBe(false);
    const load = (list: FdaRecord[]) => ({ fda: async () => list, fsis: async () => [] });
    const run = async (list: FdaRecord[]) => {
      const items = addToKitchen([], { ...lipo, text: "" }, "t").items;
      return (await recheckKitchen(items, { post: async (refs) => ({ checkedAt: "2026-12-30T12:00:00.000Z", items: await recallBatch(refs, load(list)) }), readers: { fda: () => Promise.reject(new Error("off")), usda: () => Promise.reject(new Error("off")) } })).byId[items[0].id].status;
    };
    expect(await run(fda(PICO))).toBe("ok");
    expect(await run([])).toBe("vague");
  });
  test("a photo of only the ingredients keeps it, and a photo of another product drops it", () => {
    const held = { brand: "Acme", name: "Pico", text: "", code: "030223075097" };
    const scan = (name: string) => ({ kind: "product" as const, brand: "", name, ingredients: "tomato, onion, salt", notes: "", seen: [] });
    expect(scanToProduct(scan("") as never, held).fields.code).toBe("030223075097");
    expect(scanToProduct(scan("Salsa") as never, held).fields.code).toBeUndefined();
  });
});
