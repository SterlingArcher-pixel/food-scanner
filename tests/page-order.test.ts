import { readdirSync, readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import KitchenPage from "@/components/KitchenPage";
import RulesPage from "@/components/RulesPage";
import Scanner from "@/components/Scanner";
import { BRAND } from "@/lib/brand";

/* What the server sends before the phone has said whether this is a first visit: the welcome and the first screen, one of them hidden by CSS. */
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

describe("the first screen", () => {
  test("asks one question, then shows both ways to check a food, then the quiet lines", () => {
    inOrder(home, [BRAND.name, "Your medicines: ", "What are you about to eat?", "Scan barcode", "Take photo", "Type it in", "Saved foods", "How it decides", '<footer class="dock']);
    expect(home.match(/class="way[ "]/g)).toHaveLength(2);
  });
  test("says on both buttons what each is for", () => {
    expect(home).toMatch(/<button[^>]*class="way way--go"[^>]*>.*Scan barcode.*Packaged food.*?<\/button>/);
    expect(home).toMatch(/<label[^>]*class="way"[^>]*>.*Take photo.*Plate, menu or label.*?<\/label>/);
  });
  test("both buttons are there before the phone knows whether photo reading is on, so nothing moves when it finds out", () => {
    expect(home).toContain("Take photo");
  });
  test("says where a photo goes and that this isn't medical advice", () => {
    expect(home).toContain("An outside AI service reads your photos. This app doesn&#x27;t keep them. Your medicines stay on this phone. Not medical advice.");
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
  test("has one main area, one top heading and one set of buttons at the foot", () => {
    for (const [name, text] of Object.entries(screens)) {
      expect(text.match(/<main/g), name).toHaveLength(1);
      expect(text.match(/<h1/g), name).toHaveLength(1);
      expect(text.match(/<footer class="dock/g), name).toHaveLength(1);
    }
  });
  test("has one announced line that stays from screen to screen, there before it has anything to say", () => {
    for (const [name, text] of Object.entries(screens)) expect(text.match(/<p class="sr" role="status"><\/p><input/g), name).toHaveLength(1);
  });
  test("says it isn't medical advice, and only the scan screen, which beeps, has the beep button", () => {
    for (const [name, text] of Object.entries(screens)) {
      expect(text, name).toContain("Not medical advice.");
      expect(text.includes("Beep on. Turn it off"), name).toBe(name === "scan");
    }
  });
  test("has the same header, so the only big color that changes is the answer's own card", () => {
    const all = [...Object.values(screens), page("answer"), renderToStaticMarkup(createElement(KitchenPage))];
    for (const text of all) expect(text).toContain('<div class="band"><div class="band__in">');
    const css = readFileSync("app/globals.css", "utf8").split("\n");
    for (const l of css.filter((x) => /^\.band|data-tone/.test(x))) expect(l, l).not.toMatch(/avoid|check|none-/);
  });
  test("looks the same on a phone set to dark, so everyone gets the bright version", () => {
    expect(readFileSync("app/globals.css", "utf8")).not.toMatch(/prefers-color-scheme|data-theme/);
    expect(readFileSync("app/layout.tsx", "utf8")).not.toContain("prefers-color-scheme");
  });
  test("but the first has a way back", () => {
    expect(screens.type).toMatch(/<button type="button" class="back"><svg.*?<\/svg>Back<\/button>/);
    expect(screens.problem).toMatch(/<button type="button" class="back"><svg.*?<\/svg>Back<\/button>/);
    expect(home).not.toContain('class="back"');
    expect(screens.scan).toMatch(/<button[^>]*>Cancel<\/button>/);
  });
});

describe("the typing screen", () => {
  const text = page("type");
  test("has one main button, off until there is something to check", () => {
    expect(text).toMatch(/<button[^>]*class="btn btn--big"[^>]*disabled=""[^>]*>Check it<\/button>/);
    expect(text.match(/class="btn[ "]/g)).toHaveLength(1);
  });
  test("is named in the words a failed read uses", () => {
    expect(text).toMatch(/<h1>Type it in<\/h1>/);
  });
});

describe("a read that didn't work", () => {
  const text = page("problem");
  test("gets its own screen, with no answer on it, and the ways on", () => {
    expect(text).not.toContain('class="verdict');
    inOrder(text, ["No answer yet", "Type it in", "Scan barcode", "Take photo"]);
  });
  test("an address that asks for an answer when there is none gets the same screen, not an empty one", () => {
    expect(page("answer")).toContain("No answer yet");
  });
});

describe("the AI service", () => {
  test("is called AI on the site, and never by a brand's name, in its words or in what a phone downloads", () => {
    const files = ["app", "app/kitchen", "app/rules", "components", "lib", "lib/rules", "lib/recalls"].flatMap((dir) =>
      readdirSync(dir)
        .filter((f) => /\.tsx?$/.test(f))
        .map((f) => dir + "/" + f),
    );
    // These run on the server and never reach a phone.
    const server = ["lib/claude.ts", "lib/claude-guard.ts", "lib/attempts.ts"];
    const words = (f: string) => readFileSync(f, "utf8").replace(/\/\*[^]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "").replace(/from "@\/lib\/claude[^"]*"/g, "");
    expect(files.filter((f) => !server.includes(f) && /claude|anthropic/i.test(words(f)))).toEqual([]);
  });
  test("is said plainly: photos go outside the app, and how long they are kept is on the rules page", () => {
    const rules = renderToStaticMarkup(createElement(RulesPage));
    expect(rules.replace(/\s+/g, " ")).toContain("A photo is read by an outside AI service, which normally deletes it within 30 days.");
    for (const text of [html, rules]) expect(text).not.toContain("aren&#x27;t stored");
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
    for (const old of ["Second Beet", "fridge", "Bitemized", "receipt"]) expect(files.filter((f) => new RegExp("\\b" + old + "\\b").test(readFileSync(f, "utf8"))), old).toEqual([]);
  });
});
