import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import BarcodeEntry from "@/components/BarcodeEntry";

const html = renderToStaticMarkup(createElement(BarcodeEntry, { busy: false, value: "028400090896", onValue: () => {}, onLookup: () => {} }));

test("the typed-number form leaves the camera to the Scan barcode button", () => {
  expect(html).toContain("Look up");
  expect(html).not.toContain("Scan with camera");
  // The camera covers the whole screen, so it can't live inside a form that is folded away.
  expect(html).not.toContain('role="dialog"');
});
test("a scanned number is filled in, so its digits can be compared with the package", () => {
  expect(html).toMatch(/<input[^>]*id="barcode"[^>]*value="028400090896"/);
});
