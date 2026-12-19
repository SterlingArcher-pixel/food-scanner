import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import Scanner from "@/components/Scanner";

const html = renderToStaticMarkup(createElement(Scanner));
const at = (needle: string) => {
  const i = html.indexOf(needle);
  expect(i, needle).toBeGreaterThan(-1);
  return i;
};

test("the page runs header, safety notice, results, typed entry, profile", () => {
  const order = [at('class="scanbtn"'), at("Not medical advice."), at('id="h-results"'), at('id="entry"'), at('id="profile"')];
  expect(order).toEqual([...order].sort((a, b) => a - b));
});
test("the safety notice keeps its full wording", () => {
  expect(html).toContain("A result of No flags found never means safe");
  expect(html).toContain("care team&#x27;s instructions come first");
});
test("the typed entry panel is named for the header link that jumps to it", () => {
  expect(html).toMatch(/<h2 id="h-scan">Type it in<\/h2>/);
});
