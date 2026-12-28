import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import Hero from "@/components/Hero";

const render = (props: { busy?: boolean; status?: string; photo?: ReactNode; working?: { elapsed: string; onCancel: () => void } } = {}) =>
  renderToStaticMarkup(createElement(Hero, { chip: "Tacrolimus", busy: false, onScan: () => {}, onProfile: () => {}, ...props }));

test("the header names the app, has a button that reopens the profile questions, and a link to typing", () => {
  const html = render();
  expect(html).toMatch(/<h1[^>]*>Food scanner<\/h1>/);
  expect(html).toMatch(/<button[^>]*class="hero__chip"[^>]*>.*Change your answers: .*Tacrolimus<\/button>/);
  expect(html.match(/<button/g)).toHaveLength(2);
  expect(html).toMatch(/<a[^>]*href="#entry"[^>]*>Type it in<\/a>/);
});
test("the barcode choice says what it does, and under it what it is for", () => {
  const html = render();
  expect(html.match(/class="scanbtn"/g)).toHaveLength(1);
  // "Scan" alone was read as "scan my food". The button names the thing it reads.
  expect(html).toMatch(/<button[^>]*class="scanbtn"[^>]*>.*Scan barcode<\/button>/);
  expect(html).toMatch(/<span[^>]*class="choice__for"[^>]*>Packaged food<\/span>/);
});
test("with photo reading on there are two choices side by side, barcode first, each with what it is for", () => {
  const html = render({ photo: createElement("label", { className: "scanbtn" }, "Take photo") });
  expect(html.match(/class="choice"/g)).toHaveLength(2);
  expect(html).toMatch(/class="choices".*Scan barcode.*Packaged food.*Take photo.*Plate or menu/);
  expect(html).toMatch(/<span[^>]*class="choice__for"[^>]*>Plate or menu<\/span>/);
});
test("with photo reading off there is one choice, and nothing about a plate", () => {
  const html = render();
  expect(html.match(/class="choice"/g)).toHaveLength(1);
  expect(html).not.toContain("Plate or menu");
  expect(html).not.toContain("Take photo");
});
test("each choice's button is tied to the line that says what it is for", () => {
  const html = render({ photo: createElement("label", { className: "scanbtn" }, "Take photo") });
  expect(html).toMatch(/<button[^>]*class="scanbtn"[^>]*aria-describedby="for-barcode"/);
  expect(html).toMatch(/<span[^>]*id="for-barcode"[^>]*>Packaged food<\/span>/);
  expect(html).toMatch(/<span[^>]*id="for-photo"[^>]*>Plate or menu<\/span>/);
});
test("the Scan button is switched off while a lookup or a photo read is running", () => {
  expect(render({ busy: true })).toMatch(/<button[^>]*class="scanbtn"[^>]*disabled=""/);
  expect(render({ busy: false })).not.toMatch(/disabled/);
});
test("a status message is announced from the header, from a region that stays on the page while empty", () => {
  expect(render({ status: "Looking up the barcode." })).toMatch(/<p[^>]*role="status"[^>]*>Looking up the barcode\.<\/p>/);
  expect(render()).toMatch(/<p[^>]*role="status"[^>]*><\/p>/);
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
