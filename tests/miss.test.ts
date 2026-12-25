import { describe, expect, test } from "vitest";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { CONCEPTS, faults, load, report, scoreAll } from "./miss/score";

const BASELINE = join(__dirname, "miss", "baseline.json");
const REPORT = join(__dirname, "miss", "report.md");

describe("miss test set", () => {
  test("every item has a source, an id of its own and known concepts", () => {
    const items = [...load("labels"), ...load("menus")];
    const ids = items.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const i of items) {
      expect(i.url).toMatch(/^https:\/\//);
      expect(["A", "B", "C", "D", "E", "F"]).toContain(i.half);
      for (const c of [...i.expect, ...i.review]) expect(CONCEPTS.has(c), `${i.id} ${c}`).toBe(true);
      for (const c of i.expect) expect(i.review.includes(c), `${i.id} ${c} both expected and left to review`).toBe(false);
    }
  });

  test("misses and wrong flags match the recorded baseline exactly", () => {
    const rows = scoreAll();
    const now = faults(rows);
    if (process.env.MISS_REPORT) writeFileSync(REPORT, report(rows));
    if (process.env.MISS_UPDATE || !existsSync(BASELINE)) {
      writeFileSync(BASELINE, JSON.stringify(now, null, 1) + "\n");
      if (!process.env.MISS_UPDATE) throw new Error("No baseline yet: wrote one. Run again.");
    }
    const was = JSON.parse(readFileSync(BASELINE, "utf8"));
    // A new miss or wrong flag fails here. So does a fix, until the baseline is updated with MISS_UPDATE=1.
    expect(now.missed).toEqual(was.missed);
    expect(now.wrong).toEqual(was.wrong);
  });
});
