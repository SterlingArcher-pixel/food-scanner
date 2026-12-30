import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import Scanner from "@/components/Scanner";

/* What the server sends before the phone has said whether this is a first visit: the welcome screen and the fridge, one of them hidden by CSS. */
const html = renderToStaticMarkup(createElement(Scanner));
/* The screen an answer opens on. */
const check = renderToStaticMarkup(createElement(Scanner, { start: "check" }));
const at = (needle: string) => {
  const i = check.indexOf(needle);
  expect(i, needle).toBeGreaterThan(-1);
  return i;
};

test("the answer screen runs name, tabs, a way to start, typed entry, safety notice, links, then the way back", () => {
  // Typing sits above the results, so a result that appears while someone types never pushes the box they are typing in.
  const order = [at('class="band '), at('class="tabs"'), at("Scan barcode"), at('id="entry"'), at("Not medical advice."), at('href="/rules"'), at("Back to the fridge")];
  expect(order).toEqual([...order].sort((a, b) => a - b));
});
test("the app opens on the fridge, with its name, both ways to check a food, and nothing to scroll past", () => {
  expect(html).toMatch(/<h1[^>]*>Second Beet<\/h1>/);
  expect(html).toContain("What are you about to eat?");
  expect(html).not.toContain('class="tabs"');
  expect(html).not.toContain('id="entry"');
});
test("the safety notice keeps its full wording", () => {
  expect(check).toContain("A result of No flags found never means safe");
  expect(check).toContain("care team&#x27;s instructions come first");
});
test("the typed entry panel is named in the words a failed read uses", () => {
  expect(check).toMatch(/<h2 id="h-scan">Type it in<\/h2>/);
});
test("the profile card, the rules table and the source list are off the main screen", () => {
  // ">Your profile<" is the old card's heading. The privacy line under the choices says "Your profile is never sent", and stays.
  for (const gone of ['id="profile"', ">Your profile<", "Rules in this app", "<table"]) for (const page of [html, check]) expect(page, gone).not.toContain(gone);
});
test("the welcome screen is sent along, marked so CSS can show it alone on a first visit", () => {
  expect(html).toMatch(/class="setup setup--boot"/);
  expect(html).toContain("Let&#x27;s set up what to check for you");
});
test("both ways to check a food are on the page before the phone knows whether photo reading is on, so nothing moves when it finds out", () => {
  expect(html).toMatch(/<button[^>]*class="key"[^>]*>.*Barcode.*Packaged food.*<\/button>/);
  expect(html).toMatch(/<label[^>]*class="key"[^>]*>.*Photo.*Plate, menu or label.*<\/label>/);
  expect(check).toMatch(/<button[^>]*class="key"[^>]*>.*Scan barcode.*<\/button>/);
  expect(check).toMatch(/<label[^>]*class="key"[^>]*>.*Photograph the label.*<\/label>/);
  expect(check).toMatch(/<nav[^>]*class="tabs".*Barcode<\/button>.*Photo<\/button>/);
});
test("both screens say where a photo goes", () => {
  expect(html).toContain("Photos go to Claude to be read and aren&#x27;t stored. Your profile is never sent.");
  expect(check).toContain("Keep other people out of a photo. Photos go to Claude to be read and aren&#x27;t stored. Your profile is never sent.");
});
test("each screen has one main area and one top heading", () => {
  for (const page of [html.slice(html.indexOf('class="app')), check.slice(check.indexOf('class="app'))]) {
    expect(page.match(/<main/g)).toHaveLength(1);
    expect(page.match(/<h1/g)).toHaveLength(1);
  }
});
test("one line on each screen is announced, and it is there before it has anything to say", () => {
  for (const page of [html, check]) expect(page.match(/<p class="sr" role="status"><\/p>/g)).toHaveLength(1);
});
test("the app is called Second Beet everywhere a person can see its name", () => {
  for (const page of [html, check]) expect(page).not.toMatch(/Food scanner/i);
});
