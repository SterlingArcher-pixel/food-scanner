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
  for (const gone of ['id="profile"', "Your profile", "Rules in this app", "How it decides", "<table"]) expect(html, gone).not.toContain(gone);
});
test("the welcome screen is sent along, marked so CSS can show it alone on a first visit", () => {
  expect(html).toMatch(/class="setup setup--boot"/);
  expect(html).toContain("Let&#x27;s set up what to check for you");
});
