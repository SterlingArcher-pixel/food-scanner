import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import KitchenList from "@/components/KitchenList";
import KitchenPage from "@/components/KitchenPage";
import KitchenStrip from "@/components/KitchenStrip";
import Results from "@/components/Results";
import SaveToKitchen from "@/components/SaveToKitchen";
import Scanner from "@/components/Scanner";
import { addToKitchen, kitchenHeadline, kitchenRows, kitchenSaveMessage, KITCHEN_MAX, mergeRecalls, type KitchenItem, type KitchenRecall, type KitchenRecalls } from "@/lib/kitchen";
import type { RecallHit, SourceResult } from "@/lib/recalls/match";
import { activeRules } from "@/lib/rules/engine";
import type { Profile } from "@/lib/rules/types";
import { productResult } from "@/lib/scan-apply";

/* Every product here is made up. */

const T = "2026-12-25T12:00:00.000Z";
const tac: Profile = { meds: ["tac"], team: "" };
const rules = activeRules(tac);
const products = [
  { brand: "Harbor", name: "Nova-Style Smoked Salmon", text: "Atlantic salmon, salt, sugar. Keep refrigerated." },
  { brand: "Oatfield", name: "Honey Granola Bars", text: "Whole grain oats, honey, sunflower oil, sea salt." },
  { brand: "Sunrise", name: "Citrus Blend Juice", text: "Water, grapefruit juice concentrate. Pasteurized." },
  { brand: "Acme", name: "Mystery Snack", text: "" },
  { brand: "Greenway", name: "Rolled Oats", text: "Whole grain rolled oats." },
];
const items = products.map((p) => addToKitchen([], p, T).items[0]);
const hit: RecallHit = { source: "FDA", title: "Oatfield Honey Granola Bars 6 ct", reason: "Undeclared peanut", date: "2026-12-01", classification: "Class I", number: "F-0412", url: "https://www.fda.gov/safety/recalls", codes: "Best by MAR 2027", near: true };
const ok = (source: "FDA" | "USDA", hits: RecallHit[] = []): SourceResult => ({ source, status: "ok", hits, total: hits.length });
const clear = (its: KitchenItem[]) => Object.fromEntries(its.map((i) => [i.id, { status: "ok", results: [ok("FDA"), ok("USDA")] } as KitchenRecall]));
const done: KitchenRecalls = { status: "done", checkedAt: T, byId: { ...clear(items), [items[1].id]: { status: "ok", results: [ok("FDA", [hit]), ok("USDA")] } } };
const list = (recalls: KitchenRecalls, its = items, more: { busy?: boolean; removed?: string } = {}) =>
  renderToStaticMarkup(
    createElement(KitchenList, {
      rows: kitchenRows(its, rules, tac, recalls),
      headline: kitchenHeadline(its, more.busy ? { status: "loading" } : recalls, "2:14 PM"),
      busy: !!more.busy,
      removed: more.removed,
      onRemove: () => {},
      onRetry: () => {},
      onUndo: () => {},
    }),
  );

describe("the kitchen list on screen", () => {
  test("groups come in order, each under its own heading, and only the groups that hold something", () => {
    const html = list(done);
    const at = (s: string) => html.indexOf(s);
    const titles = ["Possible recall match", "Avoid", "No flags found", "Not checked: no ingredients on file"];
    for (const t of titles) expect(at(`>${t}</h2>`), t).toBeGreaterThan(-1);
    expect(titles.map((t) => at(`>${t}</h2>`))).toEqual([...titles.map((t) => at(`>${t}</h2>`))].sort((a, b) => a - b));
    expect(html).not.toContain(">Ask or check first</h2>");
    expect(at(">Oatfield Honey Granola Bars<")).toBeLessThan(at(">Harbor Nova-Style Smoked Salmon<"));
  });

  test("a possible match shows the recall's own words, its lot codes and a link to the agency", () => {
    const html = list(done);
    expect(html).toMatch(/class="strip strip--match"><div class="strip__head"><span class="strip__title">Possible recall match<\/span>/);
    expect(html).toContain("Oatfield Honey Granola Bars 6 ct");
    expect(html).toContain("Undeclared peanut");
    expect(html).toContain("Best by MAR 2027");
    expect(html).toContain('href="https://www.fda.gov/safety/recalls"');
    expect(html).toContain("Compare the lot codes and dates above with your package.");
    expect(html).toContain("It may be a different size, flavor or lot.");
  });

  test("a recalled item with no flags doesn't wear a No flags found label next to its recall, and one with flags keeps its level", () => {
    const html = list(done);
    const card = (name: string, from: string) => from.slice(from.indexOf(`>${name}<`), from.indexOf("Remove " + name));
    expect(card("Oatfield Honey Granola Bars", html)).not.toContain("pill");
    expect(card("Greenway Rolled Oats", html)).toMatch(/class="pill pill--none">No flags</);
    const salmonHit: RecallHit = { ...hit, title: "Harbor Nova-Style Smoked Salmon 4 oz", number: "F-0600" };
    const both = list({ status: "done", checkedAt: T, byId: { ...clear(items), [items[0].id]: { status: "ok", results: [ok("FDA", [salmonHit]), ok("USDA")] } } });
    expect(card("Harbor Nova-Style Smoked Salmon", both)).toMatch(/class="pill pill--avoid">Avoid</);
  });

  test("each item names its flags, opens to the reasons, says when it was saved, and can be removed by name", () => {
    const html = list(done);
    // The closed line says what was found and the answer. Opening it shows each reason.
    const line = (name: string) => html.slice(html.indexOf(name)).match(/^[^]*?<\/summary>/)![0].replace(/<[^>]*>/g, "|");
    expect(line("Harbor Nova-Style Smoked Salmon")).toMatch(/Refrigerated smoked fish\|+Avoid\|/);
    expect(html.slice(html.indexOf("Harbor Nova-Style Smoked Salmon"))).toMatch(/<\/summary>[^]*?class="flag flag--avoid"[^]*?<\/details>/);
    expect(html).toMatch(/Saved (Dec 25|25 Dec)/);
    expect(html).toContain('aria-label="Remove Harbor Nova-Style Smoked Salmon from saved foods"');
  });

  test("the line about recalls is there and announced, with no button when both lists were read", () => {
    const html = list(done);
    expect(html).toMatch(/role="status"[^>]*>Possible recall match on 1 of your 5 saved items as of 2:14 PM\./);
    expect(html).not.toContain("Try again");
  });

  test("when a list couldn't be read, there is a way to try again", () => {
    const usdaDown = Object.fromEntries(items.map((i) => [i.id, { status: "ok", results: [ok("FDA"), { source: "USDA", status: "error" }] } as KitchenRecall]));
    expect(list({ status: "done", checkedAt: T, byId: usdaDown })).toMatch(/<button type="button" class="btn btn--ghost">Try again<\/button>/);
    const dead = Object.fromEntries(items.map((i) => [i.id, { status: "error" } as KitchenRecall]));
    expect(list({ status: "done", checkedAt: T, byId: dead })).toMatch(/<button type="button" class="btn btn--ghost">Try again<\/button>/);
  });

  test("while a check runs, the line says so and what was found before stays on screen", () => {
    const html = list(done, items, { busy: true });
    expect(html).toContain("Checking FDA and USDA recall lists for your 5 saved items.");
    expect(html).not.toContain("Try again");
    expect(html).toContain(">Possible recall match</h2>");
  });

  test("an item with too little of a name says recalls weren't checked for it", () => {
    const byId = { ...clear(items), [items[3].id]: { status: "vague" as const } };
    expect(list({ status: "done", checkedAt: T, byId })).toContain("Recalls weren&#x27;t checked for this one: its name is too short to match a recall.");
  });

  test("a match kept from an earlier check says so on its card", () => {
    const usdaHit: RecallHit = { ...hit, source: "USDA", number: "U-9", title: "Harbor Nova-Style Smoked Salmon 4 oz", url: "https://www.fsis.usda.gov/recalls" };
    const before = { checkedAt: T, byId: { ...clear(items), [items[0].id]: { status: "ok", results: [ok("FDA"), ok("USDA", [usdaHit])] } as KitchenRecall } };
    const failed = { checkedAt: T, byId: Object.fromEntries(items.map((i) => [i.id, { status: "ok", results: [ok("FDA"), { source: "USDA", status: "error" }] } as KitchenRecall])) };
    const html = list({ status: "done", ...mergeRecalls(before, failed) });
    expect(html).toContain("Couldn&#x27;t recheck USDA just now. This match is from an earlier check.");
    expect(html).toContain("Harbor Nova-Style Smoked Salmon 4 oz");
  });

  test("a recall that only shares the brand stays behind a disclosure and doesn't move the item up", () => {
    const related: RecallHit = { ...hit, title: "Oatfield Trail Mix 12 oz", number: "F-0500", near: false };
    const html = list({ status: "done", checkedAt: T, byId: { ...clear(items), [items[1].id]: { status: "ok", results: [ok("FDA", [related]), ok("USDA")] } } });
    expect(html).not.toContain(">Possible recall match</h2>");
    expect(html).toMatch(/<summary[^>]*>See related recalls<\/summary>/);
    expect(html).toContain("Oatfield Trail Mix 12 oz");
  });

  test("on a card, related recalls come after the flags, since they are the least likely to matter", () => {
    const related: RecallHit = { ...hit, title: "Harbor Smoked Trout 8 oz", number: "F-0501", near: false };
    const html = list({ status: "done", checkedAt: T, byId: { ...clear(items), [items[0].id]: { status: "ok", results: [ok("FDA", [related]), ok("USDA")] } } });
    const card = html.slice(html.indexOf(">Harbor Nova-Style Smoked Salmon<"));
    const order = [card.indexOf('class="flag '), card.indexOf("See related recalls"), card.indexOf("Remove Harbor Nova-Style Smoked Salmon")];
    expect(order.every((i) => i > -1)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  test("flags raised without an ingredient list say where they came from", () => {
    const [bare] = addToKitchen([], { brand: "Harbor", name: "Nova-Style Smoked Salmon", text: "" }, T).items;
    const html = list({ status: "idle" }, [bare]);
    expect(html).toContain("These flags come from the name alone. No ingredient list is on file. Scan it again to check its ingredients.");
  });

  test("an item with no flags and no ingredient list says it wasn't checked", () => {
    expect(list(done)).toContain("No ingredients on file. Scan it again and photograph the ingredient list to check it.");
  });

  test("a recalled item with no ingredient list still says its ingredients weren't checked", () => {
    const [bare] = addToKitchen([], { brand: "Oatfield", name: "Honey Granola Bars", text: "" }, T).items;
    const html = list({ status: "done", checkedAt: T, byId: { [bare.id]: { status: "ok", results: [ok("FDA", [hit]), ok("USDA")] } } }, [bare]);
    expect(html).toContain(">Possible recall match</h2>");
    expect(html).toContain("No ingredients on file. Scan it again and photograph the ingredient list to check it.");
  });

  test("an empty list says how to fill it", () => {
    const html = list({ status: "idle" }, []);
    expect(html).toContain("Nothing saved yet.");
    expect(html).toContain("Save this food");
    expect(html).not.toContain("Try again");
  });

  test("a removed item can be put back, and the offer is still there when it was the last one", () => {
    const line = /role="status"[^>]*>Removed Acme Mystery Snack\.\s*<button type="button" class="linkbtn">Undo<\/button>/;
    const html = list(done, items.filter((i) => i.name !== "Mystery Snack"), { removed: "Acme Mystery Snack" });
    expect(html).toMatch(line);
    expect(list({ status: "idle" }, [], { removed: "Acme Mystery Snack" })).toMatch(line);
    // It is the last thing in the list, where it can stay at the foot of the screen however far down the item was.
    expect(html.indexOf("Removed Acme Mystery Snack")).toBeGreaterThan(html.lastIndexOf("</section>"));
  });

  test("nothing on the screen says safe or not recalled", () => {
    for (const html of [list(done), list({ status: "loading" }), list({ status: "done", checkedAt: T, byId: {} }), list({ status: "done", checkedAt: T, byId: clear(items) })]) {
      expect(html).not.toMatch(/\bsafe to\b|is safe|not recalled|no recalls|all clear/i);
    }
  });
});

describe("the kitchen page before the phone's list is read", () => {
  const html = renderToStaticMarkup(createElement(KitchenPage));

  test("it has its name, a way back and the safety notice", () => {
    expect(html).toMatch(/<h1[^>]*>.*Saved foods.*<\/h1>/);
    expect(html).toMatch(/<a[^>]*class="btn btn--big"[^>]*href="\/"[^>]*>Check a food<\/a>/);
    expect(html).toContain("Not medical advice.");
  });

  test("it says what is kept on the phone and what is sent", () => {
    expect(html).toContain("The list is saved on this phone only.");
    expect(html).toContain("Clearing this site&#x27;s data erases it, and Safari on an iPhone can erase it by itself after a week without a visit.");
    expect(html).toContain("Each item&#x27;s brand and name, and its barcode if you scanned one, are sent to this site to be matched against the FDA and USDA recall lists. They aren&#x27;t stored or logged there.");
    expect(html).toContain("Your medications and the ingredient lists never leave this phone.");
  });

  test("it says what a recall answer does and doesn't cover", () => {
    expect(html).toContain("A recall match is on the brand and product name, or on the barcode when you scanned one and the recall prints it. It is never on the lot.");
    expect(html).toContain("No match found only means these two lists had nothing under that brand, name or barcode.");
  });

  test("it doesn't claim the list is empty before it has looked", () => {
    expect(html).not.toContain("Nothing saved yet.");
    expect(html).toContain("Reading the list saved on this phone.");
  });
});

describe("the saved foods notice on the first screen", () => {
  const strip = (recalls: KitchenRecalls) => renderToStaticMarkup(createElement(KitchenStrip, { count: items.length, headline: kitchenHeadline(items, recalls, "2:14 PM") }));

  test("it links to the list, says how many are saved, and carries the recall line", () => {
    const html = strip(done);
    expect(html).toMatch(/<a class="kstrip__open" href="\/kitchen">Open saved foods<\/a>/);
    expect(html).toContain("Saved foods: 5");
    expect(html).toMatch(/role="status"[^>]*>Possible recall match on 1 of your 5 saved items as of 2:14 PM\./);
    expect(html).toContain("strip--match");
  });

  test("with nothing found it stays quiet in color and still says when it was checked", () => {
    const html = strip({ status: "done", checkedAt: T, byId: clear(items) });
    expect(html).toContain("strip--none");
    expect(html).toContain("as of 2:14 PM");
  });
});

describe("saving from a product result", () => {
  const save = (state: "absent" | "same" | "differs", message = "") => renderToStaticMarkup(createElement(SaveToKitchen, { state, message, onSave: () => {} }));

  test("a product that isn't saved offers to save it and says where it is kept", () => {
    const html = save("absent");
    expect(html).toMatch(/<button type="button" class="btn btn--ghost">Save this food<\/button>/);
    expect(html).toContain("Stays on this phone. Checked for recalls each time you open the app.");
  });

  test("one saved with other label text offers to update the saved copy", () => {
    const html = save("differs");
    expect(html).toMatch(/<button type="button" class="btn btn--ghost">Update the saved copy<\/button>/);
    expect(html).toContain("This food is saved with different label text.");
  });

  test("one already saved as it is shows that, with the way to the list and no button", () => {
    const html = save("same");
    expect(html).toContain("Saved.");
    expect(html).toMatch(/<a href="\/kitchen">Open saved foods<\/a>/);
    expect(html).not.toContain("<button");
  });

  test("what the last tap did is announced", () => {
    expect(save("same", kitchenSaveMessage("added"))).toMatch(/role="status"[^>]*>Saved\. It is checked/);
    expect(save("absent", "")).toMatch(/<p class="status" role="status"><\/p>/);
  });
});

describe("what saving says", () => {
  test("each outcome has its own plain sentence", () => {
    expect(kitchenSaveMessage("added")).toBe("Saved. It is checked for recalls each time you open the app.");
    expect(kitchenSaveMessage("updated")).toBe("Updated the saved copy.");
    expect(kitchenSaveMessage("full")).toBe(`Saved foods is full at ${KITCHEN_MAX} items. Remove one to save this.`);
    expect(kitchenSaveMessage("unnamed")).toBe("Add a brand or a name first, so the item can be told apart.");
    expect(kitchenSaveMessage("failed")).toBe("Couldn't save on this phone. Its storage is full or switched off.");
  });
});

describe("where saving sits on the scanner", () => {
  test("the save control comes right after the product's result and before the recall and outbreak lines", () => {
    const html = renderToStaticMarkup(
      createElement(Results, {
        mode: "product",
        results: [productResult(products[0], rules, tac)],
        profile: tac,
        rules,
        save: createElement("div", { id: "save-probe" }),
        strips: createElement("div", { id: "strips-probe" }),
      }),
    );
    const order = [html.indexOf("Refrigerated smoked fish"), html.indexOf('id="save-probe"'), html.indexOf('id="strips-probe"')];
    expect(order.every((i) => i > -1)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  test("with nothing on screen there is nothing to save", () => {
    const html = renderToStaticMarkup(createElement(Results, { mode: "product", results: [], profile: tac, rules, save: createElement("div", { id: "save-probe" }) }));
    expect(html).not.toContain("save-probe");
  });

  test("the first screen always has a way to the saved foods, and no notice about them until something is saved", () => {
    const html = renderToStaticMarkup(createElement(Scanner));
    expect(html).toMatch(/<a class="row" href="\/kitchen">.*?Saved foods.*?None yet/);
    expect(html).not.toContain("kstrip");
  });
});
