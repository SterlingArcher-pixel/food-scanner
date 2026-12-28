import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import Scanner from "@/components/Scanner";

/* What the server sends before the phone has said whether this is a first visit: the welcome screen and the scanner, one of them hidden by CSS. */
const html = renderToStaticMarkup(createElement(Scanner));
const at = (needle: string) => {
  const i = html.indexOf(needle);
  expect(i, needle).toBeGreaterThan(-1);
  return i;
};

test("the scanner runs header, safety notice, results, typed entry, then a link to the rules", () => {
  const order = [at('class="mainview"'), at('class="scanbtn"'), at("Not medical advice."), at('id="h-results"'), at('id="entry"'), at('href="/rules"')];
  expect(order).toEqual([...order].sort((a, b) => a - b));
});
test("the safety notice keeps its full wording", () => {
  expect(html).toContain("A result of No flags found never means safe");
  expect(html).toContain("care team&#x27;s instructions come first");
});
test("the typed entry panel is named for the header link that jumps to it", () => {
  expect(html).toMatch(/<h2 id="h-scan">Type it in<\/h2>/);
});
test("the profile card, the rules table and the source list are off the main screen", () => {
  // ">Your profile<" is the old card's heading. The privacy line under the choices says "Your profile is never sent", and stays.
  for (const gone of ['id="profile"', ">Your profile<", "Rules in this app", "How it decides", "<table"]) expect(html, gone).not.toContain(gone);
});
test("the welcome screen is sent along, marked so CSS can show it alone on a first visit", () => {
  expect(html).toMatch(/class="setup setup--boot"/);
  expect(html).toContain("Let&#x27;s set up what to check for you");
});
test("both ways to check a food are on the page before the phone knows whether photo reading is on, so nothing moves when it finds out", () => {
  expect(html).toMatch(/<button[^>]*class="scanbtn"[^>]*>.*Scan barcode<\/button>/);
  expect(html).toMatch(/<label[^>]*class="scanbtn"[^>]*for="scan-photo"[^>]*>.*Take photo<\/label>/);
  expect(html).toContain("Packaged food");
  expect(html).toContain("Plate or menu");
});
test("the line under the choices says where a photo goes, and no longer explains the buttons", () => {
  expect(html).toContain("Keep other people out of a photo. Photos go to Claude to be read and aren&#x27;t stored. Your profile is never sent.");
  expect(html).not.toContain("Scan reads a barcode.");
});
