import { beforeEach, describe, expect, test, vi } from "vitest";
import {
  addToKitchen,
  KITCHEN_MAX,
  kitchenHeadline,
  kitchenRows,
  kitchenSnapshot,
  kitchenState,
  loadKitchen,
  mergeRecalls,
  nearHits,
  parseKitchen,
  removeFromKitchen,
  restoreToKitchen,
  saveKitchen,
  type KitchenItem,
  type KitchenRecall,
  type KitchenRecalls,
} from "@/lib/kitchen";
import { recheckKitchen } from "@/lib/kitchen-recalls";
import { readBatchBody, recallBatch } from "@/lib/recalls/batch";
import type { BrowserReaders } from "@/lib/recalls/browser-fallback";
import type { FdaRecord } from "@/lib/recalls/fda";
import type { RecallHit, SourceResult } from "@/lib/recalls/match";
import { activeRules } from "@/lib/rules/engine";
import type { Profile } from "@/lib/rules/types";
import * as words from "@/lib/words";

/* Every product here is made up. */

const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
});

const T0 = "2026-12-25T10:00:00.000Z";
const T1 = "2026-12-25T11:00:00.000Z";
const salmon = { brand: "Harbor", name: "Nova-Style Smoked Salmon", text: "Atlantic salmon, salt, sugar. Keep refrigerated." };
const bars = { brand: "Oatfield", name: "Honey Granola Bars", text: "Whole grain oats, honey, sunflower oil, sea salt." };
const juice = { brand: "Sunrise", name: "Citrus Blend Juice", text: "Water, orange juice concentrate, grapefruit juice concentrate. Pasteurized." };
const tac: Profile = { meds: ["tac"], team: "" };

const hit = (title: string, near: boolean): RecallHit => ({
  source: "FDA", title, reason: "Listeria", date: "2026-12-01", classification: "Class I", number: "F-1", url: "https://www.fda.gov/", codes: "LOT 7", near,
});
const ok = (source: "FDA" | "USDA", hits: RecallHit[] = []): SourceResult => ({ source, status: "ok", hits, total: hits.length });
const down = (source: "FDA" | "USDA"): SourceResult => ({ source, status: "error" });

describe("what the phone keeps", () => {
  test("a saved product comes back as it was saved, newest first", () => {
    let list: KitchenItem[] = [];
    list = addToKitchen(list, salmon, T0).items;
    list = addToKitchen(list, bars, T1).items;
    saveKitchen(list);
    expect(loadKitchen().map((i) => [i.brand, i.name, i.text, i.savedAt])).toEqual([
      ["Oatfield", "Honey Granola Bars", bars.text, T1],
      ["Harbor", "Nova-Style Smoked Salmon", salmon.text, T0],
    ]);
  });

  test("saving the same product again updates it and doesn't list it twice", () => {
    const first = addToKitchen([], salmon, T0);
    expect(first.outcome).toBe("added");
    const again = addToKitchen(first.items, { ...salmon, name: "  nova-style smoked salmon ", text: "New label text" }, T1);
    expect(again.outcome).toBe("updated");
    expect(again.items).toHaveLength(1);
    expect(again.items[0].text).toBe("New label text");
    expect(again.items[0].savedAt).toBe(T1);
  });

  test("a product with no name and no brand can't be saved, and a full list says it is full", () => {
    expect(addToKitchen([], { brand: " ", name: "", text: "water" }, T0).outcome).toBe("unnamed");
    let list: KitchenItem[] = [];
    for (let i = 0; i < KITCHEN_MAX; i++) list = addToKitchen(list, { brand: "Acme", name: "Thing " + i, text: "" }, T0).items;
    const more = addToKitchen(list, bars, T1);
    expect(more.outcome).toBe("full");
    expect(more.items).toHaveLength(KITCHEN_MAX);
    // One that is already on the list can still be updated when the list is full.
    expect(addToKitchen(list, { brand: "Acme", name: "Thing 3", text: "new" }, T1).outcome).toBe("updated");
  });

  test("removing takes one item and leaves the rest", () => {
    const list = addToKitchen(addToKitchen([], salmon, T0).items, bars, T1).items;
    expect(removeFromKitchen(list, list[0].id).map((i) => i.name)).toEqual(["Nova-Style Smoked Salmon"]);
  });

  test("a blocked store, or junk in it, reads as an empty kitchen", () => {
    expect(parseKitchen("not json")).toEqual([]);
    expect(parseKitchen('{"a":1}')).toEqual([]);
    expect(parseKitchen(JSON.stringify([{ name: 7 }, null, "x", { brand: "", name: "", text: "t" }]))).toEqual([]);
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: () => { throw new Error("blocked"); } };
    expect(kitchenSnapshot()).toBe("");
    expect(loadKitchen()).toEqual([]);
  });

  test("saving says whether the phone kept it", () => {
    const list = addToKitchen([], salmon, T0).items;
    expect(saveKitchen(list)).toBe(true);
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: () => null, setItem: () => { throw new Error("full"); } };
    expect(saveKitchen(list)).toBe(false);
    (globalThis as { localStorage?: unknown }).localStorage = undefined;
    expect(saveKitchen(list)).toBe(false);
  });

  test("what is read back is capped: the list, and each field", () => {
    const many = Array.from({ length: KITCHEN_MAX + 20 }, (_, i) => ({ brand: "B", name: "N" + i, text: "x".repeat(9000), savedAt: T0 }));
    const read = parseKitchen(JSON.stringify(many));
    expect(read).toHaveLength(KITCHEN_MAX);
    expect(read[0].text).toHaveLength(4000);
  });
});

describe("the list as it is shown", () => {
  const items = [salmon, bars, juice, { brand: "Acme", name: "Mystery Snack", text: "" }].map((p, i) => addToKitchen([], p, i === 0 ? T0 : T1).items[0]);
  const rules = activeRules(tac);

  test("items are grouped: a possible recall match first, then avoid, ask or check, no flags, and not checked", () => {
    const recalls: KitchenRecalls = { status: "done", checkedAt: T1, byId: { [items[1].id]: { status: "ok", results: [ok("FDA", [hit("Oatfield Honey Granola Bars", true)]), ok("USDA")] } } };
    const rows = kitchenRows(items, rules, tac, recalls);
    expect(rows.map((r) => [r.item.name, r.group])).toEqual([
      ["Honey Granola Bars", "recall"],
      ["Nova-Style Smoked Salmon", "avoid"],
      ["Citrus Blend Juice", "avoid"],
      ["Mystery Snack", "unchecked"],
    ]);
  });

  test("flags are worked out from today's answers, not from the day the item was saved", () => {
    const nobody: Profile = { meds: ["oth"], team: "" };
    const group = (p: Profile) => kitchenRows(items, activeRules(p), p, { status: "idle" }).find((r) => r.item.name === "Citrus Blend Juice")!.group;
    expect(group(tac)).toBe("avoid");
    expect(group(nobody)).toBe("none");
  });

  test("a recall that only shares the brand doesn't move an item to the top", () => {
    const recalls: KitchenRecalls = { status: "done", checkedAt: T1, byId: { [items[1].id]: { status: "ok", results: [ok("FDA", [hit("Oatfield Trail Mix", false)]), ok("USDA")] } } };
    expect(kitchenRows(items, rules, tac, recalls).find((r) => r.item.name === "Honey Granola Bars")!.group).toBe("none");
  });
});

describe("the one line about recalls", () => {
  const items = [salmon, bars, juice].map((p) => addToKitchen([], p, T0).items[0]);
  const all = (r: SourceResult[]) => Object.fromEntries(items.map((i) => [i.id, { status: "ok" as const, results: r }]));
  const line = (recalls: KitchenRecalls) => kitchenHeadline(items, recalls, "2:14 PM");

  test("while checking, it says so", () => {
    expect(line({ status: "loading" })).toEqual({ kind: "loading", incomplete: false, text: "Checking FDA and USDA recall lists for your 3 saved items." });
  });

  test("a possible match is counted, and never worded as certain", () => {
    const byId = { ...all([ok("FDA"), ok("USDA")]), [items[0].id]: { status: "ok" as const, results: [ok("FDA", [hit("Harbor Smoked Salmon", true)]), ok("USDA")] } };
    expect(line({ status: "done", checkedAt: T1, byId })).toEqual({ kind: "match", incomplete: false, text: "Possible recall match on 1 of your 3 saved items as of 2:14 PM." });
  });

  test("nothing found is worded as no match found, with the time", () => {
    expect(line({ status: "done", checkedAt: T1, byId: all([ok("FDA"), ok("USDA")]) })).toEqual({
      kind: "none",
      incomplete: false,
      text: "No match found for your 3 saved items in FDA or USDA lists as of 2:14 PM.",
    });
  });

  test("an outage is never worded as nothing found", () => {
    expect(line({ status: "done", checkedAt: T1, byId: all([ok("FDA"), down("USDA")]) })).toEqual({
      kind: "partial",
      incomplete: true,
      text: "No match found in the FDA list for your 3 saved items as of 2:14 PM. Couldn't check USDA right now.",
    });
    const dead = Object.fromEntries(items.map((i) => [i.id, { status: "error" as const }]));
    expect(line({ status: "done", checkedAt: T1, byId: dead })).toEqual({
      kind: "error",
      incomplete: true,
      text: "Couldn't check FDA or USDA right now. Your saved items haven't been rechecked.",
    });
  });

  test("an item with too little of a name is said to be unchecked", () => {
    const byId = { ...all([ok("FDA"), ok("USDA")]), [items[2].id]: { status: "vague" as const } };
    expect(line({ status: "done", checkedAt: T1, byId }).text).toBe(
      "No match found for 2 of your saved items in FDA or USDA lists as of 2:14 PM. 1 item has too little of a name to match a recall, so it wasn't checked.",
    );
  });

  test("a list of one is worded for one item", () => {
    const [one] = items;
    const say = (recalls: KitchenRecalls) => kitchenHeadline([one], recalls, "2:14 PM").text;
    const byId = (r: KitchenRecall) => ({ [one.id]: r });
    expect(say({ status: "loading" })).toBe("Checking FDA and USDA recall lists for your saved item.");
    expect(say({ status: "done", checkedAt: T1, byId: byId({ status: "ok", results: [ok("FDA", [hit("Harbor Smoked Salmon", true)]), ok("USDA")] }) })).toBe("Possible recall match on your saved item as of 2:14 PM.");
    expect(say({ status: "done", checkedAt: T1, byId: byId({ status: "ok", results: [ok("FDA"), ok("USDA")] }) })).toBe("No match found for your saved item in FDA or USDA lists as of 2:14 PM.");
    expect(say({ status: "done", checkedAt: T1, byId: byId({ status: "ok", results: [ok("FDA"), down("USDA")] }) })).toBe("No match found in the FDA list for your saved item as of 2:14 PM. Couldn't check USDA right now.");
    expect(say({ status: "done", checkedAt: T1, byId: byId({ status: "error" }) })).toBe("Couldn't check FDA or USDA right now. Your saved item hasn't been rechecked.");
    expect(say({ status: "done", checkedAt: T1, byId: byId({ status: "vague" }) })).toBe("Your saved item has too little of a name to match a recall, so nothing was checked.");
  });

  test("no wording ever says safe or not recalled", () => {
    const states: KitchenRecalls[] = [
      { status: "idle" },
      { status: "loading" },
      { status: "done", checkedAt: T1, byId: all([ok("FDA"), ok("USDA")]) },
      { status: "done", checkedAt: T1, byId: all([down("FDA"), down("USDA")]) },
      { status: "done", checkedAt: T1, byId: {} },
    ];
    for (const s of states) expect(line(s).text).not.toMatch(/\bsafe\b|not recalled|no recalls|all clear/i);
  });
});

describe("rechecking the saved items", () => {
  const items = [salmon, bars, { brand: "", name: "Snack", text: "" }].map((p) => addToKitchen([], p, T0).items[0]);
  const noReaders: BrowserReaders = { fda: () => Promise.reject(new Error("off")), usda: () => Promise.reject(new Error("off")) };

  test("one request carries every item that can be matched, and nothing but its brand and name", async () => {
    const sent: unknown[] = [];
    const r = await recheckKitchen(items, {
      post: async (refs) => {
        sent.push(refs);
        return { checkedAt: T1, items: refs.map(() => ({ results: [ok("FDA"), ok("USDA")] })) };
      },
      readers: noReaders,
    });
    expect(sent).toEqual([[{ brand: "Harbor", name: "Nova-Style Smoked Salmon" }, { brand: "Oatfield", name: "Honey Granola Bars" }]]);
    expect(r.checkedAt).toBe(T1);
    expect(r.byId[items[0].id]).toEqual({ status: "ok", results: [ok("FDA"), ok("USDA")] });
    expect(r.byId[items[2].id]).toEqual({ status: "vague" });
  });

  test("a source the server couldn't check is asked from the phone, once for the whole list", async () => {
    let usdaReads = 0;
    const readers: BrowserReaders = {
      fda: () => Promise.reject(new Error("off")),
      usda: async () => {
        usdaReads++;
        return [];
      },
    };
    const r = await recheckKitchen(items, {
      post: async (refs) => ({ checkedAt: T1, items: refs.map(() => ({ results: [ok("FDA"), down("USDA")] })) }),
      readers: { fda: readers.fda, usda: memo(readers.usda) },
    });
    expect(r.byId[items[0].id]).toEqual({ status: "ok", results: [ok("FDA"), ok("USDA")] });
    expect(usdaReads).toBe(1);
  });

  test("an answer the phone can't read counts as not checked, never as nothing found", async () => {
    for (const junk of [{ results: "none" }, { results: [{ source: "FDA" }] }, { results: [ok("FDA")] }, null, 7, { error: "too_vague" }, { results: [{ source: "FDA", status: "ok", hits: "x", total: 0 }, ok("USDA")] }]) {
      const r = await recheckKitchen(items, { post: async (refs) => ({ checkedAt: T1, items: refs.map(() => junk as never) }), readers: noReaders });
      expect(r.byId[items[0].id], JSON.stringify(junk)).toEqual({ status: "error" });
    }
    // Too few answers: the items past the end were not checked.
    const short = await recheckKitchen(items, { post: async () => ({ checkedAt: T1, items: [{ results: [ok("FDA"), ok("USDA")] }] }), readers: noReaders });
    expect(short.byId[items[0].id]).toEqual({ status: "ok", results: [ok("FDA"), ok("USDA")] });
    expect(short.byId[items[1].id]).toEqual({ status: "error" });
  });

  test("the time of the check is the oldest list used, including one the phone had been holding", async () => {
    const heldAt = Date.parse("2026-12-25T10:20:00.000Z");
    const readers: BrowserReaders = { fda: () => Promise.reject(new Error("off")), usda: async () => [], heldSince: (source) => (source === "USDA" ? heldAt : undefined) };
    const r = await recheckKitchen(items, { post: async (refs) => ({ checkedAt: T1, items: refs.map(() => ({ results: [ok("FDA"), down("USDA")] })) }), readers });
    expect(r.checkedAt).toBe("2026-12-25T10:20:00.000Z");   // older than the server's 11:00
    const offline = await recheckKitchen(items, { post: async () => { throw new Error("offline"); }, readers, now: () => T1 });
    expect(offline.checkedAt).toBe("2026-12-25T10:20:00.000Z");   // only the phone's list was used
  });

  test("with the site and both agencies unreachable, every item reads as couldn't check", async () => {
    const r = await recheckKitchen(items, { post: async () => { throw new Error("offline"); }, readers: noReaders, now: () => T1 });
    expect(r.byId[items[0].id]).toEqual({ status: "error" });
    expect(r.byId[items[1].id]).toEqual({ status: "error" });
    expect(r.checkedAt).toBe(T1);
  });
});

/** The app's readers keep a list for an hour. This stands in for that. */
function memo<T>(load: () => Promise<T>): () => Promise<T> {
  let held: Promise<T> | null = null;
  return () => (held ??= load());
}

describe("matching a list of products on the server", () => {
  const fda: FdaRecord[] = [
    { number: "F-1", description: "Harbor Nova-Style Smoked Salmon 4 oz", firm: "Harbor Foods", reason: "Listeria", codes: "LOT 7", date: "2026-12-01", classification: "Class I" },
  ];

  test("both lists are read once for the whole batch, and each product gets its own answer", async () => {
    let fdaReads = 0;
    let usdaReads = 0;
    const out = await recallBatch(
      [{ brand: "Harbor", name: "Nova-Style Smoked Salmon" }, { brand: "Oatfield", name: "Honey Granola Bars" }, { brand: "", name: "Snack" }],
      { fda: async () => (fdaReads++, fda), fsis: async () => (usdaReads++, []) },
    );
    expect([fdaReads, usdaReads]).toEqual([1, 1]);
    expect(out).toHaveLength(3);
    expect(out[2]).toEqual({ error: "too_vague" });
    const first = out[0] as { results: SourceResult[] };
    expect(first.results.map((r) => r.status)).toEqual(["ok", "ok"]);
    expect(first.results[0].status === "ok" && first.results[0].hits.map((h) => [h.number, h.near])).toEqual([["F-1", true]]);
    const second = out[1] as { results: SourceResult[] };
    expect(second.results.every((r) => r.status === "ok" && r.total === 0)).toBe(true);
  });

  test("each recall record is broken into words once for the whole batch, not once per product", async () => {
    const fold = vi.spyOn(words, "foldWords");
    const many = Array.from({ length: 12 }, (_, i) => ({ brand: "Harbor", name: "Smoked Salmon Number " + i }));
    const usda = [{ field_title: "Millbrook Foods Recalls Chicken Sausage", field_product_items: "12-oz. packages of Millbrook Smoked Chicken Sausage", field_establishment: "Millbrook Foods", field_recall_date: "2026-12-10", field_recall_number: "031-2026" }];
    await recallBatch(many, { fda: async () => fda, fsis: async () => usda });
    const onRecords = fold.mock.calls.filter(([text]) => /Harbor Foods|Millbrook Foods/.test(String(text))).length;
    fold.mockRestore();
    // One FDA record and one USDA record, whose title-and-firm is read separately for the brand check.
    expect(onRecords).toBeLessThanOrEqual(3);
  });

  test("a list that can't be read is an error for every product, logged once", async () => {
    const logged: string[] = [];
    const out = await recallBatch(
      [{ brand: "Harbor", name: "Nova-Style Smoked Salmon" }, { brand: "Oatfield", name: "Honey Granola Bars" }],
      { fda: async () => fda, fsis: async () => { throw new Error("HTTP 403"); } },
      (source) => logged.push(source),
    );
    expect(out.map((o) => ("results" in o ? o.results.map((r) => r.source + ":" + r.status) : o))).toEqual([
      ["FDA:ok", "USDA:error"],
      ["FDA:ok", "USDA:error"],
    ]);
    expect(logged).toEqual(["USDA"]);
  });
});

describe("what the server accepts for a whole kitchen", () => {
  test("brands and names come through in the order sent, trimmed and capped", () => {
    const got = readBatchBody({ items: [{ brand: "  Harbor ", name: "Nova-Style   Smoked Salmon" }, { brand: "B".repeat(500), name: "N".repeat(500) }] });
    expect(got).toEqual({
      items: [
        { brand: "Harbor", name: "Nova-Style Smoked Salmon" },
        { brand: "B".repeat(120), name: "N".repeat(160) },
      ],
    });
  });

  test("nothing but the brand and the name is kept, whatever else is sent", () => {
    const got = readBatchBody({ items: [{ brand: "Harbor", name: "Smoked Salmon", text: "salmon, salt", meds: ["tac"], id: "x" }], profile: { meds: ["tac"] } });
    expect(got).toEqual({ items: [{ brand: "Harbor", name: "Smoked Salmon" }] });
  });

  test("a junk entry keeps its place as an empty product, so answers still line up with what was sent", () => {
    const got = readBatchBody({ items: [null, { brand: 7, name: ["x"] }, "salmon", { brand: "Harbor", name: "Smoked Salmon" }] });
    expect(got).toEqual({ items: [{ brand: "", name: "" }, { brand: "", name: "" }, { brand: "", name: "" }, { brand: "Harbor", name: "Smoked Salmon" }] });
  });

  test("a body that isn't a list of items is refused, and so is an empty or oversized list", () => {
    for (const bad of [null, "x", 3, [], {}, { items: "x" }, { items: {} }]) expect(readBatchBody(bad), JSON.stringify(bad)).toEqual({ error: "bad_request" });
    expect(readBatchBody({ items: [] })).toEqual({ error: "missing_product" });
    const many = Array.from({ length: KITCHEN_MAX + 1 }, (_, i) => ({ brand: "Harbor", name: "Item " + i }));
    expect(readBatchBody({ items: many })).toEqual({ error: "too_many" });
    expect(readBatchBody({ items: many.slice(0, KITCHEN_MAX) })).toHaveProperty("items");
  });
});

describe("a product saved without its ingredient list", () => {
  const front = { brand: "Harbor", name: "Garden Crackers", text: "Baked with care. Family recipe since 1952." };
  const rules = activeRules(tac);

  test("label wording that isn't an ingredient list never ends as No flags found", () => {
    const [item] = addToKitchen([], { ...front, noList: true }, T0).items;
    expect(item.noList).toBe(true);
    expect(kitchenRows([item], rules, tac, { status: "idle" })[0].group).toBe("unchecked");
    // The same words saved as an ingredient list are a checked product.
    const [listed] = addToKitchen([], front, T0).items;
    expect(listed.noList).toBeUndefined();
    expect(kitchenRows([listed], rules, tac, { status: "idle" })[0].group).toBe("none");
  });

  test("it survives being stored and read back, and its flags still count", () => {
    const [item] = addToKitchen([], { brand: "Harbor", name: "Nova-Style Smoked Salmon", text: "Keep refrigerated.", noList: true }, T0).items;
    saveKitchen([item]);
    expect(loadKitchen()[0].noList).toBe(true);
    expect(kitchenRows(loadKitchen(), rules, tac, { status: "idle" })[0].group).toBe("avoid");
  });
});

describe("whether what is on screen is already saved", () => {
  const list = addToKitchen([], salmon, T0).items;

  test("a product not on the list is absent, and one with nothing to call it is unnamed", () => {
    expect(kitchenState(list, bars)).toBe("absent");
    expect(kitchenState(list, { brand: "", name: " ", text: "oats" })).toBe("unnamed");
  });

  test("the same product with the same text is the same, however its name is spaced or cased", () => {
    expect(kitchenState(list, { ...salmon, name: " nova-style  smoked salmon" })).toBe("same");
  });

  test("the same product with different text, or with its list now missing, differs", () => {
    expect(kitchenState(list, { ...salmon, text: "Atlantic salmon, salt." })).toBe("differs");
    expect(kitchenState(list, { ...salmon, noList: true })).toBe("differs");
  });
});

describe("putting a removed item back", () => {
  test("it returns to the place it was taken from", () => {
    const list = [salmon, bars, juice].map((p) => addToKitchen([], p, T0).items[0]);
    const without = removeFromKitchen(list, list[1].id);
    expect(restoreToKitchen(without, list[1], 1).map((i) => i.name)).toEqual(list.map((i) => i.name));
  });

  test("an item that is already back isn't listed twice, and a full list isn't overfilled", () => {
    const list = [salmon, bars].map((p) => addToKitchen([], p, T0).items[0]);
    expect(restoreToKitchen(list, list[0], 0)).toHaveLength(2);
    let full: KitchenItem[] = [];
    for (let i = 0; i < KITCHEN_MAX; i++) full = addToKitchen(full, { brand: "Acme", name: "Thing " + i, text: "" }, T0).items;
    expect(restoreToKitchen(full, list[0], 0)).toHaveLength(KITCHEN_MAX);
  });
});

describe("a match is kept until a later check of the same list comes back without it", () => {
  const items = [salmon, bars].map((p) => addToKitchen([], p, T0).items[0]);
  const [a, b] = items.map((i) => i.id);
  const usdaHit: RecallHit = { ...hit("Harbor Nova-Style Smoked Salmon 4 oz", true), source: "USDA", number: "U-9" };
  const before = { checkedAt: T0, byId: { [a]: { status: "ok", results: [ok("FDA"), ok("USDA", [usdaHit])] }, [b]: { status: "ok", results: [ok("FDA"), ok("USDA")] } } as Record<string, KitchenRecall> };

  test("a list that couldn't be read this time keeps the match it had, marked as from the earlier check", () => {
    const now = { checkedAt: T1, byId: { [a]: { status: "ok", results: [ok("FDA"), down("USDA")] }, [b]: { status: "ok", results: [ok("FDA"), down("USDA")] } } as Record<string, KitchenRecall> };
    const merged = mergeRecalls(before, now);
    expect(merged.checkedAt).toBe(T1);
    expect(nearHits(merged.byId[a]).map((h) => h.number)).toEqual(["U-9"]);
    expect(merged.byId[a]).toMatchObject({ status: "ok", kept: ["USDA"] });
    // Nothing was found for the other item before, so there is nothing to keep: it is simply not checked.
    expect(merged.byId[b]).toEqual(now.byId[b]);
  });

  test("when nothing could be read at all, the match still stays", () => {
    const now = { checkedAt: T1, byId: { [a]: { status: "error" }, [b]: { status: "error" } } as Record<string, KitchenRecall> };
    const merged = mergeRecalls(before, now);
    expect(nearHits(merged.byId[a]).map((h) => h.number)).toEqual(["U-9"]);
    expect(merged.byId[a]).toMatchObject({ status: "ok", kept: ["USDA"], results: [down("FDA"), ok("USDA", [usdaHit])] });
    expect(merged.byId[b]).toEqual({ status: "error" });
  });

  test("a later check that reads the list and finds nothing clears the match", () => {
    const now = { checkedAt: T1, byId: { [a]: { status: "ok", results: [ok("FDA"), ok("USDA")] }, [b]: { status: "ok", results: [ok("FDA"), ok("USDA")] } } as Record<string, KitchenRecall> };
    expect(mergeRecalls(before, now)).toEqual(now);
  });

  test("a kept match is kept again through a second failed check", () => {
    const failed = { checkedAt: T1, byId: { [a]: { status: "error" }, [b]: { status: "error" } } as Record<string, KitchenRecall> };
    const twice = mergeRecalls(mergeRecalls(before, failed), { ...failed, checkedAt: "2026-12-25T12:00:00.000Z" });
    expect(nearHits(twice.byId[a]).map((h) => h.number)).toEqual(["U-9"]);
  });

  test("with no earlier check there is nothing to keep", () => {
    const now = { checkedAt: T1, byId: { [a]: { status: "error" } } as Record<string, KitchenRecall> };
    expect(mergeRecalls(null, now)).toEqual(now);
  });

  test("the line counts a kept match and still says the list couldn't be checked", () => {
    const now = { checkedAt: T1, byId: { [a]: { status: "ok", results: [ok("FDA"), down("USDA")] }, [b]: { status: "ok", results: [ok("FDA"), down("USDA")] } } as Record<string, KitchenRecall> };
    const merged = mergeRecalls(before, now);
    expect(kitchenHeadline(items, { status: "done", ...merged }, "2:14 PM")).toEqual({
      kind: "match",
      incomplete: true,
      text: "Possible recall match on 1 of your 2 saved items as of 2:14 PM. Couldn't check USDA right now.",
    });
    const dead = mergeRecalls(before, { checkedAt: T1, byId: { [a]: { status: "error" }, [b]: { status: "error" } } });
    expect(kitchenHeadline(items, { status: "done", ...dead }, "2:14 PM")).toEqual({
      kind: "match",
      incomplete: true,
      text: "Possible recall match on 1 of your 2 saved items, from an earlier check. Couldn't check FDA or USDA right now.",
    });
  });
});
