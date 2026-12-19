import { afterEach, expect, test } from "vitest";
import { loadPasscode, loadProfile, savePasscode, saveProfile } from "@/lib/storage";

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => (data.has(k) ? (data.get(k) as string) : null),
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
  };
}
const g = globalThis as unknown as { localStorage?: unknown };
afterEach(() => {
  delete g.localStorage;
});

test("the profile round-trips through storage", () => {
  g.localStorage = fakeStorage();
  saveProfile({ meds: ["tac", "myc"], team: "kombucha" });
  expect(loadProfile()).toEqual({ meds: ["tac", "myc"], team: "kombucha" });
});

test("a saved profile that names a medication the app no longer offers loads without it", () => {
  g.localStorage = fakeStorage({ "fs.profile": JSON.stringify({ meds: ["tac", "mtx", "upa", "tnf"], team: "" }) });
  expect(loadProfile()).toEqual({ meds: ["tac"], team: "" });
});

test("a missing, corrupt or tampered profile loads as empty or cleaned", () => {
  expect(loadProfile()).toEqual({ meds: [], team: "" }); // no storage at all
  g.localStorage = fakeStorage({ "fs.profile": "{not json" });
  expect(loadProfile()).toEqual({ meds: [], team: "" });
  g.localStorage = fakeStorage({ "fs.profile": JSON.stringify({ meds: ["tac", "bogus", 7], team: 42 }) });
  expect(loadProfile()).toEqual({ meds: ["tac"], team: "" });
});

test("storage that throws never breaks the app", () => {
  g.localStorage = {
    getItem: () => {
      throw new Error("blocked");
    },
    setItem: () => {
      throw new Error("blocked");
    },
  };
  expect(loadProfile()).toEqual({ meds: [], team: "" });
  expect(() => saveProfile({ meds: ["tac"], team: "" })).not.toThrow();
  expect(loadPasscode()).toBe("");
  expect(() => savePasscode("pw")).not.toThrow();
});

test("the passcode round-trips and can be cleared", () => {
  g.localStorage = fakeStorage();
  savePasscode("pw");
  expect(loadPasscode()).toBe("pw");
  savePasscode("");
  expect(loadPasscode()).toBe("");
});
