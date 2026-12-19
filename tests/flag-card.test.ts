import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import FlagCard from "@/components/FlagCard";
import { activeRules, checkItem } from "@/lib/rules/engine";
import type { Profile } from "@/lib/rules/types";

const tac: Profile = { meds: ["tac"], team: "" };
const card = (name: string, text: string) => {
  const flag = checkItem({ name, text }, activeRules(tac), tac, "product").flags[0];
  return renderToStaticMarkup(createElement(FlagCard, { flag }));
};

test("a grapefruit flag shows the swap caution under its own label, not as a safer choice", () => {
  const html = card("Juice", "grapefruit juice");
  expect(html).toContain("Before you swap: ");
  expect(html).toContain("other oranges");
  expect(html).not.toContain("Safer choice");
});
test("a food-safety flag still shows its safer choice and no swap caution", () => {
  const html = card("Deli turkey slices", "Turkey breast.");
  expect(html).toContain("Safer choice: ");
  expect(html).not.toContain("Before you swap");
});
test("a flag names its level in words, beside an icon that screen readers skip", () => {
  const html = card("Juice", "grapefruit juice");
  expect(html).toMatch(/<span class="flag__level">Avoid<\/span>/);
  expect(html).toMatch(/<div class="flag__tab" aria-hidden="true"><svg/);
});
test("a likely ingredient on a menu shows as Ask, with its own marker", () => {
  const flag = checkItem({ name: "Caesar salad", text: "" }, activeRules(tac), tac, "menu").flags[0];
  const html = renderToStaticMarkup(createElement(FlagCard, { flag }));
  expect(html).toMatch(/<span class="flag__level">Ask<\/span>/);
  expect(html).toContain("flag--ask");
});
test("a flag that rests on a hospital handout is labelled Ask your team, not Avoid or Check", () => {
  const html = card("Juice", "pomegranate juice");
  expect(html).toMatch(/<span class="flag__level">Ask your team<\/span>/);
  expect(html).toContain("flag--check");
});
