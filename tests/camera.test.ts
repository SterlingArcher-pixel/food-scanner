import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { CameraFrame } from "@/components/BarcodeCamera";
import Scanner from "@/components/Scanner";
import { cameraLine, createFailureCounter, NO_BARCODE_HINT_MS } from "@/lib/scan-watch";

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

const frame = (props: { waited?: boolean; problem?: "refused" | "unavailable" | "reader"; photo?: boolean } = {}) =>
  renderToStaticMarkup(createElement(CameraFrame, { waited: false, photo: true, ...props }));

test("the camera view starts by saying what to do, and offers a photo for anything without a barcode", () => {
  expect(cameraLine({ waited: false, photo: true })).toBe("Hold it steady in the box. No barcode? Take a photo instead.");
  expect(cameraLine({ waited: false, photo: false })).toBe("Hold it steady in the box.");
});

test("after a wait with no barcode the camera view says so and points to the way forward", () => {
  expect(cameraLine({ waited: true, photo: true })).toBe("No barcode found yet. Take a photo of the food, the menu or the label instead.");
  expect(cameraLine({ waited: true, photo: false })).toBe("No barcode found yet. If there isn't one, go back and type it in.");
  expect(NO_BARCODE_HINT_MS).toBeGreaterThanOrEqual(5_000);
  expect(NO_BARCODE_HINT_MS).toBeLessThanOrEqual(10_000);
});

test("a camera problem says what went wrong and names only the ways forward that exist", () => {
  expect(cameraLine({ problem: "refused", waited: false, photo: true })).toBe("Camera access was refused. Take a photo instead, or type the number.");
  expect(cameraLine({ problem: "refused", waited: false, photo: false })).toBe("Camera access was refused. Type the number instead.");
  expect(cameraLine({ problem: "unavailable", waited: true, photo: false })).toBe("The camera isn't available here. Type the number instead.");
  expect(cameraLine({ problem: "reader", waited: false, photo: true })).toBe(
    "The barcode reader isn't working on this phone. Take a photo instead, or type the number.",
  );
});

test("the camera view's line is announced, from a region that is there from the start", () => {
  expect(frame()).toMatch(/<p[^>]*role="status"[^>]*>Hold it steady in the box\. [^<]*<\/p>/);
  expect(frame({ waited: true })).toMatch(/<p[^>]*role="status"[^>]*>No barcode found yet\. Take a photo[^<]*<\/p>/);
  expect(frame({ problem: "refused", photo: false })).toMatch(/<p[^>]*role="status"[^>]*>Camera access was refused\. Type the number instead\.<\/p>/);
});

test("the camera is on the paper, and the machine keeps the photo and Cancel buttons", () => {
  const page = renderToStaticMarkup(createElement(Scanner, { start: "scan" }));
  const machine = page.slice(page.lastIndexOf('<footer class="machine'));
  expect(page.indexOf("<video")).toBeLessThan(page.lastIndexOf('<footer class="machine'));
  expect(machine).toMatch(/<button[^>]*>Photo instead<\/button>/);
  expect(machine).toMatch(/<button[^>]*>Cancel<\/button>/);
});

test("when the camera can't be used, its empty picture is left out so the message is what shows", () => {
  expect(frame()).toContain("<video");
  expect(frame({ waited: true })).toContain("<video");
  expect(frame({ problem: "refused" })).not.toContain("<video");
  expect(frame({ problem: "reader" })).not.toContain("<video");
});
