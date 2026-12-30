import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import CheckTop from "@/components/CheckTop";
import FridgeHome from "@/components/FridgeHome";
import KitchenShelves from "@/components/KitchenShelves";
import PhotoButton from "@/components/PhotoButton";
import { FRAME_MS, frameAt, FRAMES, framePath, swingMs } from "@/lib/fridge";
import { addToKitchen, kitchenHeadline, kitchenRows, type KitchenItem, type KitchenRecall, type KitchenRecalls } from "@/lib/kitchen";
import { activeRules } from "@/lib/rules/engine";
import type { EntryMode, Profile } from "@/lib/rules/types";
import { shelfTags, SHELF_TAGS } from "@/lib/shelf";
import { NEVER_SAFE } from "@/lib/result-state";

/* The fridge look (29 December 2026): the app opens on a closed fridge, and My kitchen is the inside of it. */

const nothing = () => {};

describe("the doors", () => {
  test("play from the first picture to the last and back, and stop on the last one however late a frame is", () => {
    expect(frameAt(0, "open")).toBe(0);
    expect(frameAt(FRAME_MS, "open")).toBe(1);
    expect(frameAt(swingMs, "open")).toBe(FRAMES - 1);
    expect(frameAt(swingMs * 5, "open")).toBe(FRAMES - 1);
    expect(frameAt(0, "closed")).toBe(FRAMES - 1);
    expect(frameAt(swingMs * 5, "closed")).toBe(0);
  });
  test("take about a second", () => {
    expect(swingMs).toBeGreaterThan(600);
    expect(swingMs).toBeLessThan(1200);
  });
  test("each picture has its own file, in a folder that changes when the pictures do", () => {
    expect(framePath(0)).toBe("/fridge/v1/00.webp");
    expect(framePath(19)).toBe("/fridge/v1/19.webp");
  });
});

const T = "2026-12-25T12:00:00.000Z";
const tac: Profile = { meds: ["tac"], team: "" };
const rules = activeRules(tac);
const make = (brand: string, name: string, text: string): KitchenItem => addToKitchen([], { brand, name, text }, T).items[0];
const items = [
  make("Greenway", "Rolled Oats", "Whole grain rolled oats."),
  make("Acme", "Mystery Snack", ""),
  make("Sunrise", "Citrus Blend Juice", "Water, grapefruit juice concentrate. Pasteurized."),
  make("Oatfield", "Honey Granola Bars", "Whole grain oats, honey, sunflower oil, sea salt."),
];
const clear = (its: KitchenItem[]) => Object.fromEntries(its.map((i) => [i.id, { status: "ok", results: [{ source: "FDA", status: "ok", hits: [], total: 0 }, { source: "USDA", status: "ok", hits: [], total: 0 }] } as KitchenRecall]));
const hit = { source: "FDA" as const, title: "Oatfield Honey Granola Bars 6 ct", reason: "Undeclared peanut", date: "2026-12-01", classification: "Class I", number: "F-0412", url: "https://www.fda.gov/safety/recalls", codes: "Best by MAR 2027", near: true };
const recalled: KitchenRecalls = { status: "done", checkedAt: T, byId: { ...clear(items), [items[3].id]: { status: "ok", results: [{ source: "FDA", status: "ok", hits: [hit], total: 1 }] } } };

describe("the tags on the shelves", () => {
  test("a possible recall comes first, then Avoid, and what wasn't checked comes last and says so", () => {
    const { tags } = shelfTags(kitchenRows(items, rules, tac, recalled));
    expect(tags.map((t) => [t.name, t.word])).toEqual([
      ["Oatfield Honey Granola Bars", "Possible recall"],
      ["Sunrise Citrus Blend Juice", "Avoid"],
      ["Greenway Rolled Oats", "No flags found"],
      ["Acme Mystery Snack", "Not checked"],
    ]);
  });
  test("each tag can say why, and a tag with no flags never reads as clear", () => {
    const { tags } = shelfTags(kitchenRows(items, rules, tac, recalled));
    expect(tags[0].why).toContain("Compare the lot codes");
    expect(tags[1].why).toContain("grapefruit");
    expect(tags[2].why).toBe(NEVER_SAFE);
    expect(NEVER_SAFE).toContain("never means safe");
    expect(tags[3].why).toContain("No ingredients on file");
  });
  test("a full kitchen shows what matters most and counts the rest, so nothing is dropped without a word", () => {
    const many = Array.from({ length: SHELF_TAGS + 5 }, (_, i) => make("Farm " + i, "Rolled Oats", "Whole grain rolled oats."));
    const juice = make("Sunrise", "Citrus Blend Juice", "Water, grapefruit juice concentrate.");
    const { tags, more } = shelfTags(kitchenRows([...many, juice], rules, tac, { status: "done", checkedAt: T, byId: clear([...many, juice]) }));
    expect(tags).toHaveLength(SHELF_TAGS);
    expect(tags[0].word).toBe("Avoid");
    expect(more).toBe(6);
  });
  test("a kitchen that just fits has no leftover count", () => {
    const some = Array.from({ length: SHELF_TAGS }, (_, i) => make("Farm " + i, "Rolled Oats", "Whole grain rolled oats."));
    expect(shelfTags(kitchenRows(some, rules, tac, { status: "loading" })).more).toBe(0);
  });
});

const photoKey = (label: string, sub: string): ReactNode => createElement(PhotoButton, { id: "p", label, sub, className: "key", onFile: nothing });
const key = (label: string): ReactNode => createElement("label", { className: "key" }, label);
const home = (over: object = {}) => renderToStaticMarkup(createElement(FridgeHome, { chip: "Tacrolimus", busy: false, photo: key("Photo"), onScan: nothing, onProfile: nothing, onType: nothing, ...over }));

describe("the closed fridge", () => {
  test("names the app, says who it is for, and asks the one question", () => {
    const html = home();
    expect(html).toMatch(/<h1[^>]*>Second Beet<\/h1>/);
    expect(html).toContain("Food flags for people on transplant medicines");
    expect(html).toContain("What are you about to eat?");
  });
  test("has the two ways to check a food, and says what the barcode one is for", () => {
    const html = home();
    expect(html).toMatch(/<button[^>]*class="key"[^>]*>.*Barcode.*Packaged food.*<\/button>/);
    expect(html).toContain("Photo");
  });
  test("the doors are a link to My kitchen, so they work before the pictures or the script have loaded", () => {
    expect(home()).toMatch(/<a[^>]*href="\/kitchen"[^>]*><span class="sr">My kitchen\. <\/span><span[^>]*>Tap to open<\/span><\/a>/);
  });
  test("where a photo goes, and that this isn't medical advice, are on the screen", () => {
    expect(home()).toContain("Photos go to Claude to be read and aren&#x27;t stored. Your profile is never sent. Not medical advice.");
  });
  test("with photo reading off, it doesn't talk about photos, and still isn't medical advice", () => {
    const html = home({ photo: undefined });
    expect(html).not.toContain("Photos go to Claude");
    expect(html).toMatch(/Menu or dish/);
    expect(html).toContain("Not medical advice.");
  });
  test("a possible recall on a saved food is said here in full, not left inside the fridge", () => {
    const headline = kitchenHeadline(items, recalled, "2:14 PM");
    const html = home({ kitchen: { count: 4, headline } });
    expect(html).toContain("strip--match");
    expect(html).toContain("Possible recall match on 1 of your 4 saved items as of 2:14 PM.");
  });
  test("a recall list that couldn't be read is said here too", () => {
    const down: KitchenRecalls = { status: "done", checkedAt: T, byId: Object.fromEntries(items.map((i) => [i.id, { status: "error" } as KitchenRecall])) };
    expect(home({ kitchen: { count: 4, headline: kitchenHeadline(items, down, "2:14 PM") } })).toContain("Couldn&#x27;t check FDA or USDA right now.");
  });
  test("with nothing to report it only counts what is saved, and doesn't say all is well", () => {
    const html = home({ kitchen: { count: 4, headline: kitchenHeadline(items, { status: "done", checkedAt: T, byId: clear(items) }, "2:14 PM") } });
    expect(html).toMatch(/Tap to open<small> ?4 saved<\/small>/);
    expect(html).not.toContain("strip--match");
    expect(html).not.toMatch(/No match found|safe|all clear/i);
  });
  test("the last answer can be opened again", () => {
    expect(home()).not.toContain("Last answer");
    expect(home({ onLast: nothing })).toMatch(/<button[^>]*>Last answer<\/button>/);
  });
  test("the keys are switched off while something is being read", () => {
    expect(home({ busy: true })).toMatch(/<button[^>]*class="key"[^>]*disabled=""/);
  });
});

describe("while a photo or a barcode is being read", () => {
  const html = home({ busy: true, waiting: { line: "Reading your photo.", elapsed: "12 seconds", onCancel: nothing } });
  test("the picture moves in on the door and says what is happening, how long it has taken, and how to stop", () => {
    expect(html).toContain("stage--push");
    expect(html).toContain("Reading your photo.");
    expect(html).toContain("12 seconds");
    expect(html).toMatch(/<button(?![^>]*disabled)[^>]*>Cancel<\/button>/);
  });
  test("there is nothing else to tap", () => {
    expect(html).not.toContain("Packaged food");
    expect(html).not.toContain('href="/kitchen"');
  });
  test("the seconds and the moving bar are kept out of what a screen reader announces", () => {
    expect(html).toMatch(/<span[^>]*class="working__time"[^>]*aria-hidden="true"[^>]*>12 seconds<\/span>/);
    expect(html).toMatch(/<div[^>]*class="working__bar"[^>]*aria-hidden="true"/);
  });
  test("a barcode lookup has no clock, and can be stopped too", () => {
    const code = home({ busy: true, waiting: { line: "Looking up the barcode.", onCancel: nothing } });
    expect(code).not.toContain("working__time");
    expect(code).toMatch(/<button(?![^>]*disabled)[^>]*>Cancel<\/button>/);
  });
});

describe("the top of an answer", () => {
  const top = (over: { tab?: EntryMode; [k: string]: unknown } = {}) =>
    renderToStaticMarkup(createElement(CheckTop, { tab: "product", photoOn: true, answered: false, busy: false, photo: photoKey("Take photo", "Plate or menu"), label: photoKey("Photograph the label", "When a barcode isn't found"), onScan: nothing, onTab: nothing, ...over } as never));
  test("each tab without an answer has its own way to start", () => {
    expect(top()).toMatch(/Scan barcode.*Packaged food.*Photograph the label/);
    expect(top()).not.toContain("Take photo");
    expect(top({ tab: "menu" })).toMatch(/Take photo.*Plate or menu/);
    expect(top({ tab: "menu" })).not.toContain("Scan barcode");
  });
  test("a tab with an answer leaves the start buttons out, so the answer is what shows", () => {
    expect(top({ answered: true })).not.toContain("Scan barcode");
    expect(top({ answered: true, tab: "menu" })).not.toContain("Take photo");
  });
  test("the start button is switched off while something is running", () => {
    expect(top({ busy: true })).toMatch(/<button[^>]*class="key"[^>]*disabled=""/);
  });
  test("with photo reading off there is nothing about a photo", () => {
    expect(top({ tab: "menu", photo: undefined, photoOn: false })).not.toMatch(/Take photo|Plate or menu/);
  });
  test("once there is an answer, the line about how it went is under the answer and not up here", () => {
    expect(top({ answered: true, status: "Found it." })).not.toContain("Found it.");
    expect(top({ answered: true, status: "Asking.", working: { elapsed: "3 seconds", onCancel: nothing } })).toContain("Asking.");
  });
  test("a line about how it went is shown, and hidden from the screen reader that already heard it", () => {
    expect(top({ status: "Found it." })).toMatch(/<p[^>]*class="hero__status"[^>]*aria-hidden="true"[^>]*>Found it\.<\/p>/);
  });
  test("a question that is running shows its time and a Cancel that works", () => {
    const html = top({ answered: true, busy: true, working: { elapsed: "3 seconds", onCancel: nothing } });
    expect(html).toContain("3 seconds");
    expect(html).toMatch(/<button(?![^>]*disabled)[^>]*>Cancel<\/button>/);
  });
});

describe("the open fridge", () => {
  const shelves = (its: KitchenItem[], recalls: KitchenRecalls, ready = true) =>
    renderToStaticMarkup(createElement(KitchenShelves, { ready, rows: kitchenRows(its, rules, tac, recalls), headline: kitchenHeadline(its, recalls, "2:14 PM") }));
  test("each saved food is a tag that says its name and its answer, in words", () => {
    const html = shelves(items, recalled);
    expect(html).toMatch(/<button[^>]*class="tag[^"]*"[^>]*><span class="tag__name">Citrus Blend Juice<\/span><span class="sr">: <\/span><span class="tag__word"><svg.*?<\/svg>Avoid<\/span><\/button>/);
    expect(html).toMatch(/<span class="tag__name">Rolled Oats<\/span><span class="sr">: <\/span><span class="tag__word">No flags found<\/span>/);
  });
  test("it says what the recall lists said, and how to close it", () => {
    const html = shelves(items, recalled);
    expect(html).toContain("Possible recall match on 1 of your 4 saved items as of 2:14 PM.");
    expect(html).toMatch(/<a[^>]*href="\/"[^>]*>Close the fridge<\/a>/);
  });
  test("an empty one says how to fill it, and has no tags", () => {
    const html = shelves([], { status: "idle" });
    expect(html).toContain("Nothing saved yet.");
    expect(html).not.toContain('class="tag');
  });
  test("before the phone's list is read it doesn't claim to be empty", () => {
    const html = shelves([], { status: "idle" }, false);
    expect(html).not.toContain("Nothing saved yet.");
    expect(html).toContain("Reading the list saved on this phone.");
  });
});
