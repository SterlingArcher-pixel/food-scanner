import { beforeEach, expect, test } from "vitest";
import { parseProfile, profileSnapshot, saveProfile } from "@/lib/storage";

const mem = new Map<string, string>();
beforeEach(() => {
  mem.clear();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  };
});

test("the saved-answers snapshot changes when the answers change, so a page that was kept open re-reads them", () => {
  const before = profileSnapshot();
  saveProfile({ meds: ["tac"], team: "" });
  const after = profileSnapshot();
  expect(after).not.toBe(before);
  expect(parseProfile(after)).toEqual({ meds: ["tac"], team: "" });
  expect(profileSnapshot()).toBe(after);
});
test("a blocked or empty store reads as no answers", () => {
  expect(parseProfile(profileSnapshot())).toEqual({ meds: [], team: "" });
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: () => { throw new Error("blocked"); } };
  expect(profileSnapshot()).toBe("");
  expect(parseProfile("not json")).toEqual({ meds: [], team: "" });
});
