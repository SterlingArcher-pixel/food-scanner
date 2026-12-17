import { afterEach, expect, test, vi } from "vitest";
import fixtureFda from "./fixtures/fda-enforcement.json";
import fixtureFsis from "./fixtures/fsis-recalls.json";
import { createBrowserReaders, fillFromBrowser } from "@/lib/recalls/browser-fallback";
import { fsisActive } from "@/lib/recalls/check";
import type { SourceResult } from "@/lib/recalls/match";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const nuggets = { brand: "Acme", name: "Chicken Nuggets" };
const fdaOk: SourceResult = { source: "FDA", status: "ok", hits: [], total: 0 };
const usdaDown: SourceResult = { source: "USDA", status: "error" };

afterEach(() => vi.unstubAllGlobals());

test("when the server couldn't reach USDA, the phone asks USDA itself and the result replaces the error", async () => {
  const asked: string[] = [];
  const fake = (async (url: string | URL | Request) => {
    asked.push(String(url));
    return json(fixtureFsis);
  }) as typeof fetch;
  const readers = createBrowserReaders(fake);
  const out = await fillFromBrowser([fdaOk, usdaDown], nuggets, readers);
  expect(out[0]).toBe(fdaOk);                                    // a source the server answered is left alone
  expect(out[1].status === "ok" && out[1].hits.map((h) => h.number)).toEqual(["031-2026"]);
  // The list is kept for the hour, so a second product doesn't download it again.
  await fillFromBrowser([fdaOk, usdaDown], { brand: "Borealis", name: "Chicken Sausages" }, readers);
  expect(asked).toEqual(["https://www.fsis.usda.gov/fsis/api/recall/v/1?field_archive_recall=0"]);
});

test("when the phone can't reach the source either, the error stands", async () => {
  const blocked = (async () => new Response("Access Denied", { status: 403 })) as typeof fetch;
  const out = await fillFromBrowser([{ source: "FDA", status: "error" }, usdaDown], nuggets, createBrowserReaders(blocked));
  expect(out).toEqual([{ source: "FDA", status: "error" }, usdaDown]);
});

test("the phone can also read FDA's list itself when the server couldn't", async () => {
  const fake = (async (url: string | URL | Request) =>
    String(url).startsWith("https://api.fda.gov") ? json(fixtureFda) : json(fixtureFsis)) as typeof fetch;
  const out = await fillFromBrowser([{ source: "FDA", status: "error" }, usdaDown], { brand: "Acme", name: "Peanut Butter Cups" }, createBrowserReaders(fake));
  expect(out[0].status === "ok" && out[0].hits.map((h) => h.number)).toEqual(["F-0123-2027"]);
  expect(out[1]).toEqual({ source: "USDA", status: "ok", hits: [], total: 0 });
});

test("from a browser, requests carry no custom User-Agent, which would make the browser ask permission first", async () => {
  const headers: (string | null)[] = [];
  const fake = (async (_url: string | URL | Request, init?: RequestInit) => {
    headers.push(new Headers(init?.headers).get("user-agent"));
    return json(fixtureFsis);
  }) as typeof fetch;
  await fsisActive(fake);
  vi.stubGlobal("window", {});
  await fsisActive(fake);
  expect(headers[0]).toContain("food-scanner/");
  expect(headers[1]).toBeNull();
});
