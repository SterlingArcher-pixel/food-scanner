import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import Hero from "@/components/Hero";

const render = (props: { busy?: boolean; status?: string; photo?: ReactNode; working?: { elapsed: string; onCancel: () => void } } = {}) =>
  renderToStaticMarkup(createElement(Hero, { chip: "Tacrolimus", busy: false, onScan: () => {}, onProfile: () => {}, ...props }));

test("the header names the app, has a button that reopens the profile questions, and offers one Scan button", () => {
  const html = render();
  expect(html).toMatch(/<h1[^>]*>Food scanner<\/h1>/);
  expect(html).toMatch(/<button[^>]*class="hero__chip"[^>]*>.*Change your answers: .*Tacrolimus<\/button>/);
  expect(html.match(/<button/g)).toHaveLength(2);
  expect(html.match(/class="scanbtn"/g)).toHaveLength(1);
  expect(html).toMatch(/<button[^>]*class="scanbtn"[^>]*>.*Scan.*<\/button>/);
  expect(html).toMatch(/<a[^>]*href="#entry"[^>]*>Type it in<\/a>/);
});
test("the Scan button is switched off while a lookup or a photo read is running", () => {
  expect(render({ busy: true })).toMatch(/<button[^>]*class="scanbtn"[^>]*disabled=""/);
  expect(render({ busy: false })).not.toMatch(/disabled/);
});
test("a status message is announced from the header, from a region that stays on the page while empty", () => {
  expect(render({ status: "Looking up the barcode." })).toMatch(/<p[^>]*role="status"[^>]*>Looking up the barcode\.<\/p>/);
  expect(render()).toMatch(/<p[^>]*role="status"[^>]*><\/p>/);
});
test("the photo action appears only when it is passed in", () => {
  expect(render({ photo: createElement("span", null, "Take a photo") })).toContain("Take a photo");
  expect(render()).not.toContain("Take a photo");
});

test("while a read is running the header shows how long it has taken and a Cancel button, and neither is there otherwise", () => {
  const html = render({ busy: true, status: "Reading your photo.", working: { elapsed: "12 seconds", onCancel: () => {} } });
  expect(html).toMatch(/<p[^>]*role="status"[^>]*>Reading your photo\.<\/p>/);
  expect(html).toContain("12 seconds");
  expect(html).toMatch(/<button[^>]*>Cancel<\/button>/);
  const idle = render({ status: "Found it. Check the ingredients below against the package." });
  expect(idle).not.toContain("Cancel");
  expect(idle).not.toContain("working");
});
test("Cancel stays usable while everything else is switched off", () => {
  const html = render({ busy: true, status: "Reading your photo.", working: { elapsed: "3 seconds", onCancel: () => {} } });
  expect(html).toMatch(/<button[^>]*class="scanbtn"[^>]*disabled=""/);
  expect(html).toMatch(/<button[^>]*>Cancel<\/button>/);
  expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Cancel/);
});
test("the running time and the moving bar are kept out of what a screen reader announces", () => {
  const html = render({ busy: true, status: "Reading your photo.", working: { elapsed: "12 seconds", onCancel: () => {} } });
  // The announced line has no number in it, so it changes when the stage changes and not every second.
  expect(html).toMatch(/<p[^>]*role="status"[^>]*>[^<0-9]*<\/p>/);
  expect(html).toMatch(/<span[^>]*class="working__time"[^>]*aria-hidden="true"[^>]*>12 seconds<\/span>/);
  expect(html).toMatch(/<div[^>]*class="working__bar"[^>]*aria-hidden="true"/);
});
