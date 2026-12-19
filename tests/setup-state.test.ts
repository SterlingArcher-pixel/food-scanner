import { afterEach, expect, test } from "vitest";
import { needsSetup, SETUP_BOOT_SCRIPT } from "@/lib/setup";
import { loadProfile, loadSetupDone, saveSetupDone } from "@/lib/storage";

const g = globalThis as unknown as { localStorage?: unknown };
afterEach(() => {
  delete g.localStorage;
});
const reader = (data: Record<string, string>) => ({
  getItem: (k: string) => (k in data ? data[k] : null),
  setItem: (k: string, v: string) => void (data[k] = v),
  removeItem: (k: string) => void delete data[k],
});
const blocked = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("blocked");
  },
};

test("setup is needed only when nothing was chosen and setup was never finished or skipped", () => {
  expect(needsSetup({ meds: [], team: "" }, false)).toBe(true);
  expect(needsSetup({ meds: [], team: "  " }, false)).toBe(true);
  expect(needsSetup({ meds: ["tac"], team: "" }, false)).toBe(false);
  expect(needsSetup({ meds: [], team: "raw sprouts" }, false)).toBe(false);
  expect(needsSetup({ meds: [], team: "" }, true)).toBe(false);
});

test("finishing or skipping setup is remembered on the phone", () => {
  g.localStorage = reader({});
  expect(loadSetupDone()).toBe(false);
  saveSetupDone();
  expect(loadSetupDone()).toBe(true);
  g.localStorage = blocked;
  expect(loadSetupDone()).toBe(false);
  expect(() => saveSetupDone()).not.toThrow();
});

test("the script that runs before the page paints decides exactly as the app does", () => {
  const cases: [string, Record<string, string> | "blocked", boolean][] = [
    ["nothing saved", {}, true],
    ["a medication saved", { "fs.profile": JSON.stringify({ meds: ["tac"], team: "" }) }, false],
    ["only a care-team list saved", { "fs.profile": JSON.stringify({ meds: [], team: "sprouts" }) }, false],
    ["an empty profile saved", { "fs.profile": JSON.stringify({ meds: [], team: "" }) }, true],
    ["setup skipped", { "fs.setup": "1" }, false],
    ["only a medication the app no longer offers", { "fs.profile": JSON.stringify({ meds: ["mtx"], team: "" }) }, true],
    ["a corrupt profile", { "fs.profile": "{not json" }, true],
    ["storage blocked", "blocked", true],
  ];
  for (const [name, data, expected] of cases) {
    const storage = data === "blocked" ? blocked : reader({ ...data });
    const attrs: Record<string, string> = {};
    const doc = { documentElement: { setAttribute: (k: string, v: string) => void (attrs[k] = v) } };
    new Function("localStorage", "document", SETUP_BOOT_SCRIPT)(storage, doc);
    expect(attrs["data-setup"] === "1", "script: " + name).toBe(expected);
    g.localStorage = storage;
    expect(needsSetup(loadProfile(), loadSetupDone()), "app: " + name).toBe(expected);
  }
});
