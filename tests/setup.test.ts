import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import Setup, { type SetupStep } from "@/components/Setup";
import type { Profile } from "@/lib/rules/types";

const none: Profile = { meds: [], team: "" };
const render = (initialStep: SetupStep, profile: Profile = none, firstTime = true, photo?: boolean) =>
  renderToStaticMarkup(
    createElement(Setup, { profile, firstTime, initialStep, photo, onSave: () => {}, onSkip: () => {}, onClose: () => {}, onScan: () => {} }),
  );
const count = (html: string, re: RegExp) => (html.match(re) || []).length;

test("the welcome screen says what is coming, that answers stay on the phone, and lets a first-time visitor skip", () => {
  const html = render("welcome");
  expect(html).toMatch(/<h1[^>]*>Let&#x27;s set up what to check for you<\/h1>/);
  expect(html).toContain("Two quick questions");
  expect(html).toContain("Your answers stay on this phone");
  expect(html).toMatch(/<button[^>]*>Get started<\/button>/);
  expect(html).toMatch(/<button[^>]*>Skip for now<\/button>/);
  expect(html).toContain("the app checks food-safety rules only");
});

test("the medications step offers the six transplant medications by drug and brand name, plus one for anything else or nothing", () => {
  const html = render("meds", { meds: ["tac", "myc"], team: "" });
  expect(html).toContain("Step 1 of 2");
  expect(html).toMatch(/<h1[^>]*>Which of these do you take\?<\/h1>/);
  expect(count(html, /<input type="checkbox"/g)).toBe(7);
  for (const word of ["Tacrolimus", "Prograf", "Envarsus XR", "Neoral", "Rapamune", "Zortress", "CellCept", "Something else, or none of these", "Steroids, methotrexate, biologics, chemo. You still get every food-safety check."]) {
    expect(html, word).toContain(word);
  }
  for (const gone of ["Methotrexate", "Rinvoq", "Humira", "Mine isn", "Other immunosuppressant"]) expect(html, gone).not.toContain(gone);
  // Someone whose medication is missing is told why the list is short and that the app still works for them.
  expect(html).toContain("Only these have medication rules in the app. Everyone gets the food-safety checks.");
  expect(html).toMatch(/<input type="checkbox" id="setup-tac"[^>]*checked=""/);
  expect(html).toMatch(/<input type="checkbox" id="setup-myc"[^>]*checked=""/);
  expect(html).not.toMatch(/<input type="checkbox" id="setup-cyc"[^>]*checked=""/);
  expect(html).toMatch(/<button[^>]*>Back<\/button>/);
  expect(html).toMatch(/<button[^>]*>Next<\/button>/);
});

test("the care-team step asks one question and only shows the list box after a yes", () => {
  const blank = render("team");
  expect(blank).toContain("Step 2 of 2");
  expect(blank).toMatch(/<h1[^>]*>Did your care team give you a list of foods to avoid\?<\/h1>/);
  expect(count(blank, /<input type="radio"/g)).toBe(2);
  expect(blank).not.toContain("<textarea");
  const filled = render("team", { meds: ["tac"], team: "Raw sprouts\nPomegranate" }, false);
  expect(filled).toMatch(/<input type="radio"[^>]*id="setup-list-yes"[^>]*checked=""/);
  expect(filled).toMatch(/<textarea[^>]*>Raw sprouts\nPomegranate<\/textarea>/);
  expect(filled).toMatch(/<button[^>]*>Finish<\/button>/);
});

test("the last screen sums up what will be checked, repeats the safety line and offers the Scan button", () => {
  const html = render("done", { meds: ["tac", "myc"], team: "Raw sprouts\nPomegranate\nSoft-serve ice cream" });
  expect(html).toMatch(/<h1[^>]*>You&#x27;re set up<\/h1>/);
  expect(html).toContain("Tacrolimus and Mycophenolate mofetil");
  // What each part looks for, not a count of rules.
  expect(html).toMatch(/Looks for \d{2,3} food, drink and supplement names, and \d{2,3} dishes and drinks/);
  expect(html).toMatch(/Looks for \d{3} food names and \d{2,3} dishes, from CDC and USDA guidance/);
  expect(html).not.toMatch(/\d+ medication rules?/);
  expect(html).toContain("3 foods");
  expect(html).toMatch(/<a[^>]*href="\/rules"[^>]*>See every rule and where it comes from<\/a>/);
  expect(html).toContain("Not medical advice.");
  expect(html).toContain("No flags found never means safe");
  expect(html).toMatch(/<button[^>]*class="scanbtn"[^>]*>.*Scan.*<\/button>/);
});

test("the last screen promises a food scan only where the camera can also take a photo of a plate or a menu", () => {
  // The Scan button opens the barcode camera. With photo reading on, that camera hands off to a photo; without it, it reads barcodes only.
  expect(render("done", none, true, true)).toContain("Scan your first food");
  for (const off of [render("done", none, true, false), render("done")]) {
    expect(off).toContain("Scan your first barcode");
    expect(off).not.toContain("Scan your first food");
  }
});

test("the last screen is plain about it when no medication was chosen, and leaves out an empty care-team list", () => {
  const html = render("done");
  expect(html).toContain("No medication chosen");
  expect(html).toContain("Medication rules are off");
  expect(html).not.toContain("Your care team&#x27;s list");
  const other = render("done", { meds: ["oth"], team: "" });
  expect(other).toContain("Something else, or none of these");
  expect(other).toContain("Medication rules are off");
  expect(other).not.toContain("No medication chosen");
  // Ticked next to a listed medication, it adds nothing to the summary: the listed one is named with its rules.
  const both = render("done", { meds: ["tac", "oth"], team: "" });
  expect(both).toMatch(/<b>Tacrolimus<\/b>/);
  expect(both).toContain("food, drink and supplement names");
  expect(both).not.toContain("Something else");
});

test("opened later from the main screen, setup starts at the questions and has no skip", () => {
  const html = render("meds", { meds: ["tac"], team: "" }, false);
  expect(html).not.toContain("Skip for now");
  expect(render("done", { meds: ["tac"], team: "" }, false, true)).not.toContain("Scan your first");
});
