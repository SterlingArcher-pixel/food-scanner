/*
 * When the saved list is checked for recalls, and the one answer every screen shows.
 * The answer is held only while the page is open: it is never stored, and a reload starts with a new check.
 */
import { mergeRecalls, type KitchenCheck, type KitchenItem, type KitchenRecall } from "@/lib/kitchen";

/** How long a complete answer stands before the list is checked again by itself: on opening a screen, or on coming back to the app. */
export const FRESH_MS = 10 * 60 * 1000;

export interface RecallState {
  check: KitchenCheck | null;
  /** When the phone got `check`, in milliseconds. */
  at: number;
  /** True while a check is running. The last answer stays in `check` meanwhile. */
  busy: boolean;
}

export interface RecallStore {
  get(): RecallState;
  subscribe(onChange: () => void): () => void;
  /** Ask, unless this exact list is being asked about right now, or a fresh and complete answer already covers it. */
  checkIfDue(items: KitchenItem[]): void;
  /** Ask now. The newest request wins: an older one that answers late is dropped. */
  run(items: KitchenItem[]): Promise<void>;
}

/** True when the answer has an entry for every item on the list. */
export function covers(check: KitchenCheck | null, items: KitchenItem[]): boolean {
  return !!check && items.every((i) => check.byId[i.id]);
}

/** Both lists were read for this item this time, or it has too little of a name to be checked at all. */
const settled = (r: KitchenRecall | undefined) => !!r && (r.status === "vague" || (r.status === "ok" && !r.kept?.length && r.results.every((s) => s.status === "ok")));

const listKey = (items: KitchenItem[]) => items.map((i) => i.id + "|" + (i.code ?? "")).join("\n");

export function createRecallStore(recheck: (items: KitchenItem[]) => Promise<KitchenCheck>, now: () => number = Date.now): RecallStore {
  let state: RecallState = { check: null, at: 0, busy: false };
  const listeners = new Set<() => void>();
  const set = (next: RecallState) => {
    state = next;
    listeners.forEach((l) => l());
  };
  // The list the running check was asked for, and a count that tells the newest request from an older one.
  let runningFor: string | null = null;
  // The barcode each answered item was asked with. A food scanned after it was saved by name is asked about again.
  let codes = new Map<string, string | undefined>();
  let asked = 0;

  async function run(items: KitchenItem[]): Promise<void> {
    const mine = ++asked;
    runningFor = listKey(items);
    set({ ...state, busy: true });
    let next: KitchenCheck;
    try {
      next = await recheck(items);
    } catch {
      // Nothing should throw past the checker. If something does, every item reads as not checked.
      next = { checkedAt: new Date(now()).toISOString(), byId: Object.fromEntries(items.map((i) => [i.id, { status: "error" as const }])) };
    }
    if (mine !== asked) return;
    runningFor = null;
    codes = new Map(items.map((i) => [i.id, i.code]));
    set({ check: mergeRecalls(state.check, next), at: now(), busy: false });
  }

  return {
    get: () => state,
    subscribe: (onChange) => {
      listeners.add(onChange);
      return () => void listeners.delete(onChange);
    },
    checkIfDue: (items) => {
      if (!items.length) return;
      if (runningFor !== null) {
        if (runningFor !== listKey(items)) void run(items);
        return;
      }
      // An answer with a list missing isn't fresh, however new it is: the next screen to open tries again.
      const complete = covers(state.check, items) && items.every((i) => settled(state.check?.byId[i.id]) && codes.get(i.id) === i.code);
      if (complete && now() - state.at < FRESH_MS) return;
      void run(items);
    },
    run,
  };
}
