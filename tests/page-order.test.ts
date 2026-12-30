import { readdirSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import Scanner from "@/components/Scanner";
import { BRAND } from "@/lib/brand";

/* What the server sends before the phone has said whether this is a first visit: the welcome and the first receipt, one of them hidden by CSS. */
const html = renderToStaticMarkup(createElement(Scanner));
const home = html.slice(html.indexOf('class="app'));
const page = (start: "answer" | "type" | "scan" | "problem") => {
  const all = renderToStaticMarkup(createElement(Scanner, { start }));
  return all.slice(all.indexOf('class="app'));
};
const inOrder = (text: string, parts: string[]) => {
  const at = parts.map((x) => text.indexOf(x));
  expect(at.every((i) => i > -1), JSON.stringify(at)).toBe(true);
  expect(at).toEqual([...at].sort((a, b) => a - b));
};

describe("the first receipt", () => {
  test("asks one question, then the quiet lines, then the machine with both ways to check a food", () => {
    inOrder(home, [BRAND.name, "What are you about to eat?", "Type it in", "Saved foods", "Your medicines", "How it decides", '<footer class="machine', "Scan barcode", "Take photo"]);
    expect(home.match(/class="key /g)).toHaveLength(2);
  });
  test("says on both buttons what each is for", () => {
    expect(home).toMatch(/<button[^>]*class="key key--one"[^>]*>.*Scan barcode.*Packaged food.*?<\/button>/);
    expect(home).toMatch(/<label[^>]*class="key key--two"[^>]*>.*Take photo.*Plate, menu or label.*?<\/label>/);
  });
  test("both buttons are there before the phone knows whether photo reading is on, so nothing moves when it finds out", () => {
    expect(home).toContain("Take photo");
  });
  test("says where a photo goes and that this isn't medical advice", () => {
    expect(home).toContain("Photos go to Claude to be read and aren&#x27;t stored. Your medicines stay on this phone. Not medical advice.");
  });
  test("offers an example, and nothing about a last answer that isn't there", () => {
    expect(home).toContain("See an example");
    expect(home).not.toContain("Last answer");
  });
  test("the profile card, the rules table and the source list are somewhere else", () => {
    for (const gone of ['id="profile"', ">Your profile<", "Rules in this app", "<table"]) expect(home, gone).not.toContain(gone);
  });
  test("the welcome is sent along, marked so CSS can show it alone on a first visit", () => {
    expect(html).toMatch(/class="setup setup--boot"/);
    expect(html).toContain("Let&#x27;s set up what to check for you");
  });
});

describe("every screen", () => {
  const screens = { home, type: page("type"), scan: page("scan"), problem: page("problem") };
  test("is one piece of paper and one machine, with one main area and one top heading", () => {
    for (const [name, text] of Object.entries(screens)) {
      expect(text.match(/<main/g), name).toHaveLength(1);
      expect(text.match(/<h1/g), name).toHaveLength(1);
      expect(text.match(/<footer class="machine/g), name).toHaveLength(1);
    }
  });
  test("has one announced line outside the paper, there before it has anything to say", () => {
    for (const [name, text] of Object.entries(screens)) expect(text.match(/<p class="sr" role="status"><\/p><input/g), name).toHaveLength(1);
  });
  test("has the sound button and says it isn't medical advice", () => {
    for (const [name, text] of Object.entries(screens)) {
      expect(text, name).toContain('class="machine__sound"');
      expect(text, name).toContain("Not medical advice.");
    }
  });
  test("but the first has a way back", () => {
    expect(screens.type).toMatch(/<button type="button">Back<\/button>/);
    expect(screens.problem).toMatch(/<button type="button">Back<\/button>/);
    expect(screens.scan).toMatch(/<button[^>]*>Cancel<\/button>/);
  });
});

describe("the typing screen", () => {
  const text = page("type");
  test("has one main button, off until there is something to check", () => {
    expect(text).toMatch(/<button[^>]*class="key key--wide"[^>]*disabled=""[^>]*>Check it<\/button>/);
    expect(text.match(/class="key /g)).toHaveLength(1);
  });
  test("is named in the words a failed read uses", () => {
    expect(text).toMatch(/<h1[^>]*id="h-scan"><span>Type it in<\/span><\/h1>/);
  });
});

describe("a read that didn't work", () => {
  const text = page("problem");
  test("gets its own paper, with no answer on it, and the ways on", () => {
    expect(text).not.toContain('class="verdict');
    inOrder(text, ["No answer yet", "Type it in", "Scan barcode", "Take photo"]);
  });
  test("an address that asks for an answer when there is none gets the same paper, not an empty one", () => {
    expect(page("answer")).toContain("No answer yet");
  });
});

describe("the name", () => {
  test("is written in one file, so changing it is one line", () => {
    const files = ["app", "app/kitchen", "app/rules", "components", "lib"].flatMap((dir) =>
      readdirSync(dir)
        .filter((f) => /\.tsx?$/.test(f))
        .map((f) => dir + "/" + f),
    );
    expect(files.filter((f) => readFileSync(f, "utf8").includes(BRAND.name))).toEqual(["lib/brand.ts"]);
    for (const old of ["Second Beet", "fridge"]) expect(files.filter((f) => new RegExp("\\b" + old + "\\b").test(readFileSync(f, "utf8"))), old).toEqual([]);
  });
});
