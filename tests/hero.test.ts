import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import Hero from "@/components/Hero";

const render = (props: { busy?: boolean; status?: string; photo?: ReactNode } = {}) =>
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
