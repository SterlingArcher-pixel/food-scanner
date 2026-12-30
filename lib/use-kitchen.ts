"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { kitchenSnapshot, parseKitchen, saveKitchen, type KitchenItem, type KitchenRecalls } from "@/lib/kitchen";
import { recheckKitchen } from "@/lib/kitchen-recalls";
import { covers, createRecallStore, type RecallState } from "@/lib/kitchen-store";
import type { BatchAnswer } from "@/lib/recalls/batch";
import type { ProductRef } from "@/lib/recalls/match";
import { phoneReaders } from "@/lib/recalls/phone-readers";

/* ---------- The saved list ---------- */

const listListeners = new Set<() => void>();
function subscribeList(onChange: () => void): () => void {
  listListeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listListeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}
const none = () => "";

/** Save the list and tell every screen on this page that shows it. Another tab hears through the browser's own storage event. False when the phone didn't keep it. */
export function writeKitchen(items: KitchenItem[]): boolean {
  const kept = saveKitchen(items);
  listListeners.forEach((l) => l());
  return kept;
}

/** The list saved on this phone. Empty on the server and on the first browser render. */
export function useSavedKitchen(): KitchenItem[] {
  const raw = useSyncExternalStore(subscribeList, kitchenSnapshot, none);
  return useMemo(() => parseKitchen(raw), [raw]);
}

/* ---------- The recall answer for the list ---------- */

/** The brands, names and barcodes go in the request body, so they are in no address and no access log. */
async function post(products: ProductRef[]): Promise<{ checkedAt: string; items: (BatchAnswer | undefined)[] }> {
  const r = await fetch("/api/recalls", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ items: products }),
    signal: AbortSignal.timeout(25000),
  });
  const j = await r.json();
  if (!r.ok || !j || !Array.isArray(j.items)) throw new Error("recalls " + r.status);
  return { checkedAt: typeof j.checkedAt === "string" ? j.checkedAt : "", items: j.items };
}

/** One store for the whole page, shared by the scanner's line and My kitchen, so both always say the same thing. */
const recallStore = createRecallStore((items) => recheckKitchen(items, { post, readers: phoneReaders }));
const NOTHING: RecallState = { check: null, at: 0, busy: false };
const nothing = () => NOTHING;

/**
 * The recall answer for every saved item. Asked when a screen with the list opens, when the app comes back into view
 * after a while, when an item is added, and on `recheck`. Taking an item off asks nothing.
 * While a new check runs, the last answer stays on screen and `busy` is true.
 */
export function useKitchenRecalls(items: KitchenItem[]): { recalls: KitchenRecalls; busy: boolean; recheck: () => void } {
  const state = useSyncExternalStore(recallStore.subscribe, recallStore.get, nothing);

  useEffect(() => {
    recallStore.checkIfDue(items);
    // A phone keeps a tab for days. Coming back to it counts as opening the app, so an old answer is checked again.
    const onShow = () => {
      if (document.visibilityState === "visible") recallStore.checkIfDue(items);
    };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [items]);

  const recalls: KitchenRecalls = !items.length ? { status: "idle" } : state.check ? { status: "done", ...state.check } : { status: "loading" };
  // True from the first render with an unanswered item, before the request has even started.
  const busy = items.length > 0 && (state.busy || !covers(state.check, items));
  return { recalls, busy, recheck: () => void recallStore.run(items) };
}
