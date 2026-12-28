import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { CameraFrame } from "@/components/BarcodeCamera";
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

const frame = (props: { waited?: boolean; problem?: "refused" | "unavailable" | "reader"; onPhoto?: () => void } = {}) =>
  renderToStaticMarkup(createElement(CameraFrame, { waited: false, onClose: () => {}, ...props }));

test("the camera view starts by saying what it reads, and offers a photo for anything without a barcode", () => {
  expect(cameraLine({ waited: false, photo: true })).toBe("Hold a barcode inside the frame. For a plate of food, a menu or a label, take a photo instead.");
  expect(cameraLine({ waited: false, photo: false })).toBe("Hold the barcode inside the frame.");
});

test("after a wait with no barcode the camera view says so and points to the way forward", () => {
  expect(cameraLine({ waited: true, photo: true })).toBe("No barcode found yet. If this is a plate of food, a menu or a label, take a photo instead.");
  expect(cameraLine({ waited: true, photo: false })).toBe("No barcode found yet. If there isn't one, close the camera and type it in.");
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

test("the camera view offers a photo only where photo reading is on, and always has a way out", () => {
  const withPhoto = frame({ onPhoto: () => {} });
  expect(withPhoto).toMatch(/<button[^>]*>Take a photo instead<\/button>/);
  expect(withPhoto).toMatch(/<button[^>]*>Close camera<\/button>/);
  const without = frame();
  expect(without).not.toContain("Take a photo instead");
  expect(without).toMatch(/<button[^>]*>Close camera<\/button>/);
});

test("the camera view's line is announced, from a region that is there from the start", () => {
  expect(frame({ onPhoto: () => {} })).toMatch(/<p[^>]*role="status"[^>]*>Hold a barcode inside the frame\. [^<]*<\/p>/);
  expect(frame({ onPhoto: () => {}, waited: true })).toMatch(/<p[^>]*role="status"[^>]*>No barcode found yet\. [^<]*take a photo instead\.<\/p>/);
  expect(frame({ problem: "refused" })).toMatch(/<p[^>]*role="status"[^>]*>Camera access was refused\. Type the number instead\.<\/p>/);
});

test("once the wait is up, or the camera has a problem, the photo button becomes the main one", () => {
  expect(frame({ onPhoto: () => {} })).toMatch(/class="btn btn--ghost"[^>]*>Take a photo instead/);
  expect(frame({ onPhoto: () => {} })).toMatch(/class="btn"[^>]*>Close camera/);
  for (const html of [frame({ onPhoto: () => {}, waited: true }), frame({ onPhoto: () => {}, problem: "reader" })]) {
    expect(html).toMatch(/class="btn"[^>]*>Take a photo instead/);
    expect(html).toMatch(/class="btn btn--ghost"[^>]*>Close camera/);
  }
});

test("when the camera can't be used, its empty picture is left out so the message sits right above the ways forward", () => {
  expect(frame({ onPhoto: () => {} })).toContain("<video");
  expect(frame({ onPhoto: () => {}, waited: true })).toContain("<video");
  expect(frame({ onPhoto: () => {}, problem: "refused" })).not.toContain("<video");
  expect(frame({ problem: "reader" })).not.toContain("<video");
});
