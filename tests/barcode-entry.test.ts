import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import BarcodeEntry, { BARCODE_FORM } from "@/components/BarcodeEntry";

const html = renderToStaticMarkup(createElement(BarcodeEntry, { value: "028400090896", onValue: () => {}, onLookup: () => {} }));

test("the typed number is sent by the button at the foot of the screen, so there is no second one beside the box", () => {
  expect(html).toContain(`<form id="${BARCODE_FORM}"`);
  expect(html).not.toContain("<button");
});
test("a number that isn't a barcode is said out loud, from a region that is there from the start", () => {
  expect(html).toMatch(/<p class="status" role="status"><\/p>/);
});
test("a scanned number is filled in, so its digits can be compared with the package", () => {
  expect(html).toMatch(/<input[^>]*id="barcode"[^>]*value="028400090896"/);
});
