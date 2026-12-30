import { expect, test } from "vitest";
import fixtureFda from "./fixtures/fda-enforcement.json";
import fixtureFsis from "./fixtures/fsis-recalls.json";
import { checkRecalls, fdaOngoing, fdaPage, fsisActive } from "@/lib/recalls/check";
import { fdaPageUrl, matchFda, trimFda, type FdaRecord } from "@/lib/recalls/fda";
import { FSIS_URL, parseFsis, trimFsis } from "@/lib/recalls/fsis";
import { recallHeadline } from "@/lib/recalls/headline";
import { canMatch, distinctiveWords, isPossibleMatch, type RecallHit, type SourceResult } from "@/lib/recalls/match";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const rec = (description: string, extra: Partial<FdaRecord> = {}): FdaRecord => ({
  description, firm: "", reason: "", codes: "", date: "2026-11-01", classification: "Class II", number: description, ...extra,
});

test("a recall is a possible match only on the brand plus a distinctive product word", () => {
  expect(isPossibleMatch({brand:"Boar's Head", name:"Strassburger Liverwurst"}, "Boar\u2019s Head Strassburger Brand Liverwurst 3.5 lb")).toBe(true);
  expect(isPossibleMatch({brand:"Great Value", name:"Organic Cinnamon Applesauce"}, "Great Value frozen cooked shrimp 2 lb bag")).toBe(false);
  expect(isPossibleMatch({brand:"", name:"Enoki Mushrooms"}, "Enoki mushrooms 200g")).toBe(true);
  expect(isPossibleMatch({brand:"", name:"Mushrooms"}, "Enoki mushrooms 200g")).toBe(false);
  expect(isPossibleMatch({brand:"Doritos", name:"Doritos"}, "Doritos Nacho Cheese 9.25 oz")).toBe(true);
  expect(distinctiveWords("Original Family Size 12 oz Organic")).toEqual([]);
});

test("a store brand doesn't match another product's recall on a word like frozen, cooked, whole or sliced", () => {
  expect(isPossibleMatch({ brand: "Great Value", name: "Frozen Broccoli Florets" }, "Great Value frozen cooked shrimp 2 lb bag")).toBe(false);
  expect(isPossibleMatch({ brand: "Great Value", name: "Whole Black Beans" }, "Great Value Whole Black Peppercorns")).toBe(false);
  expect(isPossibleMatch({ brand: "Great Value", name: "Frozen Cooked Shrimp" }, "Great Value frozen cooked shrimp 2 lb bag")).toBe(true);
});

test("plurals don't hide a match", () => {
  expect(isPossibleMatch({ brand: "Acme", name: "Peaches" }, "ACME yellow peach, 2 lb bag")).toBe(true);
  expect(isPossibleMatch({ brand: "Acme", name: "Tomatoes" }, "Acme vine tomato")).toBe(true);
  expect(isPossibleMatch({ brand: "Acme", name: "Strawberries" }, "Acme strawberry cups")).toBe(true);
  expect(isPossibleMatch({ brand: "", name: "Fresh Whole Enoki Mushrooms" }, "Enoki Mushroom 200g")).toBe(true);
});

test("a numeric brand counts, and a product too vague to match is reported as uncheckable", () => {
  expect(isPossibleMatch({ brand: "365", name: "Peanut Butter" }, "365 Everyday Value Creamy Peanut Butter 16 oz")).toBe(true);
  expect(isPossibleMatch({ brand: "365", name: "Peanut Butter" }, "Acme Creamy Peanut Butter 16 oz")).toBe(false);
  expect(canMatch({ brand: "", name: "Hummus" })).toBe(false);
  expect(canMatch({ brand: "H-E-B", name: "Milk" })).toBe(false);
  expect(canMatch({ brand: "", name: "Enoki Mushrooms" })).toBe(true);
  expect(canMatch({ brand: "Acme", name: "" })).toBe(true);
});

test("FDA: the whole ongoing list is asked for, page by page", () => {
  const url = decodeURIComponent(fdaPageUrl(1000, "KEY"));
  expect(url).toContain('search=status:"Ongoing"');
  expect(url).toContain("limit=1000");
  expect(url).toContain("skip=1000");
  expect(url).toContain("api_key=KEY");
  expect(decodeURIComponent(fdaPageUrl(0))).not.toContain("api_key");
});

test("FDA: a page is trimmed to what matching and display need, and an unexpected body throws", () => {
  const page = trimFda(fixtureFda);
  expect(page.total).toBe(3);
  expect(page.records[0]).toEqual({
    description: "Acme Peanut Butter Cups, 1.5 oz packages, UPC 0 12345 67890 5",
    firm: "Acme Candy Co.",
    reason: "Potential Salmonella contamination.",
    codes: "Lot 2281, Best By 03/14/2027",
    date: "2026-11-05",
    classification: "Class I",
    number: "F-0123-2027",
    barcodes: ["00012345678905"],
  });
  expect(trimFda({ error: { code: "NOT_FOUND" } })).toEqual({ total: 0, records: [] });
  expect(() => trimFda({ results: [] })).toThrow();            // no total: can't tell whether the list is whole
  expect(() => trimFda("<html>blocked</html>")).toThrow();
});

test("FDA: matching runs on the product text and the firm, and carries the lot codes", () => {
  const { records } = trimFda(fixtureFda);
  const cups = matchFda(records, { brand: "Acme", name: "Peanut Butter Cups" });
  expect(cups.total).toBe(1);
  expect(cups.hits[0]).toMatchObject({ source: "FDA", date: "2026-11-05", classification: "Class I", number: "F-0123-2027", codes: "Lot 2281, Best By 03/14/2027" });
  // The brand is only in the firm's name here.
  expect(matchFda(records, { brand: "Sunrise Imports", name: "Enoki Mushrooms" }).total).toBe(1);
  // No brand: any two product words, plural or not.
  expect(matchFda(records, { brand: "", name: "Fresh Whole Enoki Mushrooms" }).hits.map((h) => h.number)).toEqual(["F-0301-2027"]);
});

test("FDA: the closest product comes first, and the count says how many more there are", () => {
  const flavors = ["Garlic", "Classic", "Roasted Red Pepper", "Lemon", "Jalapeno"].map((f, i) =>
    rec(`Acme ${f} Hummus 10 oz`, { number: `F-${i}`, date: "2026-11-0" + (5 - i) }),
  );
  const r = matchFda(flavors, { brand: "Acme", name: "Lemon Hummus" });
  expect(r.total).toBe(5);
  expect(r.hits).toHaveLength(3);
  expect(r.hits[0].title).toBe("Acme Lemon Hummus 10 oz");   // not the newest, but the one that names the flavor
});

test("fdaOngoing reads every page, and refuses a list it couldn't read in full", async () => {
  const records = Array.from({ length: 1030 }, (_, i) => rec("r" + i, { number: "F-" + i }));
  const asked: number[] = [];
  const pages = async (skip: number) => {
    asked.push(skip);
    return { total: 1030, records: records.slice(skip, skip + 1000) };
  };
  expect(await fdaOngoing(pages)).toHaveLength(1030);
  expect(asked.sort((a, b) => a - b)).toEqual([0, 1000]);
  await expect(fdaOngoing(async (skip) => ({ total: 1030, records: skip === 0 ? records.slice(0, 1000) : [] }))).rejects.toThrow();
  await expect(fdaOngoing(async () => ({ total: 9000, records: [] }))).rejects.toThrow();
});

test("USDA: only current English records are kept, and list fields are read", () => {
  const list = trimFsis(fixtureFsis);
  expect(list.map((r) => r.field_recall_number)).toEqual(["031-2026", "PHA-12042026-01"]);   // Spanish copy, closed recall and old alert dropped
  expect(Object.keys(list[0])).not.toContain("field_states");
  const usda = parseFsis(list, { brand: "Acme", name: "Chicken Nuggets" });
  expect(usda.total).toBe(1);
  expect(usda.hits[0]).toMatchObject({ source: "USDA", date: "2026-12-02", classification: "Class I", number: "031-2026" });
  expect(usda.hits[0].title).toContain("Acme Foods & Sons Recalls");
  expect(usda.hits[0].reason).toBe("Product Contamination; Foreign Matter");
  expect(usda.hits[0].codes).toContain("lot code 3126A");
  expect(usda.hits[0].codes).not.toContain("\u2022");
  expect(usda.hits[0].url).toBe("https://www.fsis.usda.gov/recalls-alerts/acme-foods-sons-recalls-frozen-chicken-nuggets");
  // The brand appears only in the product lines of this alert.
  expect(parseFsis(list, { brand: "Borealis", name: "Chicken Sausages" }).total).toBe(1);
  expect(FSIS_URL).toBe("https://www.fsis.usda.gov/fsis/api/recall/v/1?field_archive_recall=0");
  expect(() => trimFsis({ error: "denied" })).toThrow();
});

const hit: RecallHit = { source: "FDA", title: "t", reason: "", date: "2026-11-05", classification: "", number: "F-1", url: "", codes: "", near: true };

test("the headline never reads an outage as no match, and always says when it was checked", () => {
  const ok0: SourceResult = { source: "FDA", status: "ok", hits: [], total: 0 };
  const usda0: SourceResult = { source: "USDA", status: "ok", hits: [], total: 0 };
  const err: SourceResult = { source: "USDA", status: "error" };
  const fda1: SourceResult = { source: "FDA", status: "ok", hits: [hit], total: 1 };
  expect(recallHeadline([ok0, usda0], "3:10 PM").text).toBe("No match found in FDA or USDA lists as of 3:10 PM");
  expect(recallHeadline([ok0, err], "3:10 PM")).toEqual({kind:"partial", text:"No match found in the FDA list as of 3:10 PM. Couldn't check USDA right now."});
  expect(recallHeadline([{source:"FDA", status:"error"}, err], "3:10 PM").text).toBe("Couldn't check FDA or USDA right now.");
  expect(recallHeadline([fda1, err], "3:10 PM").kind).toBe("match");
  expect(recallHeadline([fda1, usda0], "3:10 PM").text).toBe("Possible recall match as of 3:10 PM");
  expect(recallHeadline([fda1, err], "3:10 PM").text).toBe("Possible recall match as of 3:10 PM. Couldn't check USDA right now.");
});

const acmeCups = { brand: "Acme", name: "Peanut Butter Cups" };
const viaFetch = (fake: typeof fetch) =>
  checkRecalls(acmeCups, { fda: () => fdaOngoing((skip) => fdaPage(skip, { fetchImpl: fake })), fsis: () => fsisActive(fake) });

test("checkRecalls: FDA's 404 means an empty list, a USDA refusal is an error, and neither sinks the other", async () => {
  const fake = (async (url: string | URL | Request) =>
    String(url).startsWith("https://api.fda.gov")
      ? json({ error: { code: "NOT_FOUND" } }, 404)
      : new Response("Access Denied", { status: 403 })) as typeof fetch;
  expect(await viaFetch(fake)).toEqual([
    { source: "FDA", status: "ok", hits: [], total: 0 },
    { source: "USDA", status: "error" },
  ]);
});

test("checkRecalls: matching hits come back per source", async () => {
  const fake = (async (url: string | URL | Request) =>
    String(url).startsWith("https://api.fda.gov") ? json(fixtureFda) : json(fixtureFsis)) as typeof fetch;
  const [fda, usda] = await viaFetch(fake);
  expect(fda.status === "ok" && fda.hits.map((h) => h.number)).toEqual(["F-0123-2027"]);
  expect(usda).toEqual({ source: "USDA", status: "ok", hits: [], total: 0 });
});

test("checkRecalls: a body that isn't the expected JSON is an error, not zero hits", async () => {
  const fake = (async () => new Response("<html>blocked</html>", { status: 200 })) as typeof fetch;
  expect(await viaFetch(fake)).toEqual([
    { source: "FDA", status: "error" },
    { source: "USDA", status: "error" },
  ]);
});

test("a failed source reports why, for the server log, and requests say who is asking", async () => {
  const seen: { source: string; why: string }[] = [];
  const agents: string[] = [];
  const fake = (async (url: string | URL | Request, init?: RequestInit) => {
    agents.push(String(new Headers(init?.headers).get("user-agent")));
    return String(url).startsWith("https://api.fda.gov")
      ? json(fixtureFda)
      : new Response("<html>Access Denied</html>", { status: 403 });
  }) as typeof fetch;
  await checkRecalls(
    acmeCups,
    { fda: () => fdaOngoing((skip) => fdaPage(skip, { fetchImpl: fake })), fsis: () => fsisActive(fake) },
    (source, why) => seen.push({ source, why }),
  );
  expect(seen).toHaveLength(1);
  expect(seen[0].source).toBe("USDA");
  expect(seen[0].why).toContain("HTTP 403");
  expect(seen[0].why).toContain("Access Denied");
  expect(agents.every((a) => a.startsWith("food-scanner/"))).toBe(true);
});
