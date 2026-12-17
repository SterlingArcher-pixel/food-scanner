import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { createFailureCounter } from "@/lib/scan-watch";

test("the camera gives up after a run of unreadable frames, and one good frame resets the count", () => {
  const frames = createFailureCounter(3);
  expect(frames.fail()).toBe(false);
  expect(frames.fail()).toBe(false);
  frames.ok();
  expect(frames.fail()).toBe(false);
  expect(frames.fail()).toBe(false);
  expect(frames.fail()).toBe(true);
});

test("the barcode reader's program is served from this site, and matches the installed library", () => {
  const ours = readFileSync("public/zxing_reader.wasm");
  const theirs = readFileSync("node_modules/zxing-wasm/dist/reader/zxing_reader.wasm");
  expect(ours.equals(theirs)).toBe(true);
});
