import { describe, expect, test } from "vitest";
import { addToKitchen, nearHits, type KitchenCheck, type KitchenItem, type KitchenRecall } from "@/lib/kitchen";
import { createRecallStore, FRESH_MS } from "@/lib/kitchen-store";
import type { RecallHit, SourceResult } from "@/lib/recalls/match";

/* Every product here is made up. */

const T = "2026-12-25T12:00:00.000Z";
const item = (brand: string, name: string) => addToKitchen([], { brand, name, text: "" }, T).items[0];
const salmon = item("Harbor", "Nova-Style Smoked Salmon");
const bars = item("Oatfield", "Honey Granola Bars");
const oats = item("Greenway", "Rolled Oats");
const ok = (source: "FDA" | "USDA", hits: RecallHit[] = []): SourceResult => ({ source, status: "ok", hits, total: hits.length });
const clear: KitchenRecall = { status: "ok", results: [ok("FDA"), ok("USDA")] };
const hit: RecallHit = { source: "FDA", title: "Harbor Nova-Style Smoked Salmon 4 oz", reason: "Listeria", date: "2026-12-01", classification: "Class I", number: "F-1", url: "https://www.fda.gov/", codes: "LOT 7", near: true };
const answer = (items: KitchenItem[], each: KitchenRecall = clear): KitchenCheck => ({ checkedAt: T, byId: Object.fromEntries(items.map((i) => [i.id, each])) });

/** A checker that answers when told to, and a clock that moves when told to. */
function rig() {
  const calls: { items: KitchenItem[]; settle: (c: KitchenCheck) => void; fail: (e: Error) => void }[] = [];
  let clock = Date.parse(T);
  const store = createRecallStore(
    (items) => new Promise<KitchenCheck>((settle, fail) => calls.push({ items, settle, fail })),
    () => clock,
  );
  let changes = 0;
  store.subscribe(() => changes++);
  return { store, calls, tick: (ms: number) => (clock += ms), changes: () => changes };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe("when the saved list is checked for recalls", () => {
  test("with no answer yet, it asks, and says it is busy until the answer is in", async () => {
    const { store, calls, changes } = rig();
    expect(store.get()).toMatchObject({ check: null, busy: false });
    store.checkIfDue([salmon, bars]);
    expect(calls).toHaveLength(1);
    expect(store.get().busy).toBe(true);
    calls[0].settle(answer([salmon, bars]));
    await flush();
    expect(store.get()).toMatchObject({ busy: false, check: answer([salmon, bars]) });
    expect(changes()).toBe(2);
  });

  test("an empty list asks nothing", () => {
    const { store, calls } = rig();
    store.checkIfDue([]);
    expect(calls).toHaveLength(0);
    expect(store.get().busy).toBe(false);
  });

  test("a fresh answer that covers the list isn't asked for again, even with an item taken off", async () => {
    const { store, calls, tick } = rig();
    store.checkIfDue([salmon, bars]);
    calls[0].settle(answer([salmon, bars]));
    await flush();
    tick(FRESH_MS - 1000);
    store.checkIfDue([salmon, bars]);
    store.checkIfDue([bars]);
    expect(calls).toHaveLength(1);
  });

  test("an added item is asked about at once, with the whole list", async () => {
    const { store, calls } = rig();
    store.checkIfDue([salmon]);
    calls[0].settle(answer([salmon]));
    await flush();
    store.checkIfDue([oats, salmon]);
    expect(calls).toHaveLength(2);
    expect(calls[1].items.map((i) => i.name)).toEqual(["Rolled Oats", "Nova-Style Smoked Salmon"]);
  });

  test("an answer older than ten minutes is asked for again", async () => {
    const { store, calls, tick } = rig();
    store.checkIfDue([salmon]);
    calls[0].settle(answer([salmon]));
    await flush();
    tick(FRESH_MS + 1000);
    store.checkIfDue([salmon]);
    expect(calls).toHaveLength(2);
    // The old answer stays on hand while the new one is fetched.
    expect(store.get()).toMatchObject({ busy: true, check: answer([salmon]) });
  });

  test("two screens asking about the same list at once make one request", () => {
    const { store, calls } = rig();
    store.checkIfDue([salmon, bars]);
    store.checkIfDue([salmon, bars]);
    expect(calls).toHaveLength(1);
  });

  test("when the list changes while a check runs, the newer check's answer is the one kept", async () => {
    const { store, calls } = rig();
    store.checkIfDue([salmon]);
    store.checkIfDue([salmon, bars]);
    expect(calls).toHaveLength(2);
    calls[1].settle(answer([salmon, bars]));
    await flush();
    calls[0].settle(answer([salmon], { status: "error" }));   // the first one answers late
    await flush();
    expect(store.get()).toMatchObject({ busy: false, check: answer([salmon, bars]) });
  });

  test("asking by hand always asks, fresh answer or not", async () => {
    const { store, calls } = rig();
    store.checkIfDue([salmon]);
    calls[0].settle(answer([salmon]));
    await flush();
    void store.run([salmon]);
    expect(calls).toHaveLength(2);
    expect(store.get().busy).toBe(true);
  });

  test("a checker that breaks leaves every item as not checked, and the store no longer busy", async () => {
    const { store, calls } = rig();
    store.checkIfDue([salmon, bars]);
    calls[0].fail(new Error("boom"));
    await flush();
    const got = store.get();
    expect(got.busy).toBe(false);
    expect(got.check?.byId).toEqual({ [salmon.id]: { status: "error" }, [bars.id]: { status: "error" } });
  });

  test("a failed check after a good one doesn't make it look fresh: the next open asks again", async () => {
    const { store, calls } = rig();
    store.checkIfDue([salmon]);
    calls[0].settle(answer([salmon], { status: "error" }));
    await flush();
    store.checkIfDue([salmon]);
    expect(calls).toHaveLength(2);
  });

  test("a match found earlier is kept when a later check can't read the lists", async () => {
    const { store, calls, tick } = rig();
    store.checkIfDue([salmon]);
    calls[0].settle(answer([salmon], { status: "ok", results: [ok("FDA", [hit]), ok("USDA")] }));
    await flush();
    tick(FRESH_MS + 1000);
    store.checkIfDue([salmon]);
    calls[1].settle(answer([salmon], { status: "error" }));
    await flush();
    expect(nearHits(store.get().check?.byId[salmon.id]).map((h) => h.number)).toEqual(["F-1"]);
  });

  test("a screen that stops listening hears nothing more", async () => {
    const { store, calls } = rig();
    let heard = 0;
    const stop = store.subscribe(() => heard++);
    store.checkIfDue([salmon]);
    stop();
    calls[0].settle(answer([salmon]));
    await flush();
    expect(heard).toBe(1);
  });
});
