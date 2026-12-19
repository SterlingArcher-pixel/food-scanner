import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import BarcodeEntry from "@/components/BarcodeEntry";

const render = (camera: boolean) =>
  renderToStaticMarkup(createElement(BarcodeEntry, { busy: false, camera, onCamera: () => {}, onLookup: () => {} }));

test("the typed-number form leaves the camera to the header's Scan button", () => {
  const html = render(false);
  expect(html).toContain("Look up");
  expect(html).not.toContain("Scan with camera");
  expect(html).not.toContain('role="dialog"');
});
test("when the header opens the camera, the scanner dialog shows", () => {
  expect(render(true)).toContain('aria-label="Scan a barcode"');
});
