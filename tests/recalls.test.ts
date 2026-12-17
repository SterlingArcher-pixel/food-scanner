import { expect, test } from "vitest";
import fixtureFda from "./fixtures/fda-enforcement.json";
import fixtureFsis from "./fixtures/fsis-recalls.json";
import { checkRecalls, fdaHits, fsisActive } from "@/lib/recalls/check";
import { buildFdaUrl, parseFda } from "@/lib/recalls/fda";
import { FSIS_URL, parseFsis } from "@/lib/recalls/fsis";
import { recallHeadline } from "@/lib/recalls/headline";
import { distinctiveWords, isPossibleMatch, type SourceResult } from "@/lib/recalls/match";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

test("a recall is a possible match only on the brand plus a distinctive product word", () => {
  expect(isPossibleMatch({brand:"Boar's Head", name:"Strassburger Liverwurst"}, "Boar\u2019s Head Strassburger Brand Liverwurst 3.5 lb")).toBe(true);
  expect(isPossibleMatch({brand:"Great Value", name:"Organic Cinnamon Applesauce"}, "Great Value frozen cooked shrimp 2 lb bag")).toBe(false);
  expect(isPossibleMatch({brand:"", name:"Enoki Mushrooms"}, "Enoki mushrooms 200g")).toBe(true);
  expect(isPossibleMatch({brand:"", name:"Mushrooms"}, "Enoki mushrooms 200g")).toBe(false);
  expect(isPossibleMatch({brand:"Doritos", name:"Doritos"}, "Doritos Nacho Cheese 9.25 oz")).toBe(true);
  expect(distinctiveWords("Original Family Size 12 oz Organic")).toEqual([]);
});

test("FDA: the query asks for ongoing recalls, and only ongoing matching records come back", () => {
  expect(buildFdaUrl({brand:"Boar's Head", name:"Liverwurst"}, "KEY")).toContain("api_key=KEY");
  expect(decodeURIComponent(buildFdaUrl({brand:"Boar's Head", name:"Liverwurst"}))).toContain('status:"Ongoing"');
  const fda = parseFda(fixtureFda, {brand:"Acme", name:"Peanut Butter Cups"});
  expect(fda).toHaveLength(1);                       // the Terminated record and the other brand are dropped
  expect(fda[0]).toMatchObject({source:"FDA", date:"2026-11-05", classification:"Class I", number:"F-0123-2027"});
  expect(parseFda({error:{code:"NOT_FOUND"}}, {brand:"Acme", name:"x"})).toEqual([]);
});

test("USDA: archived and unrelated records are dropped and the text is cleaned", () => {
  const usda = parseFsis(fixtureFsis, {brand:"Acme", name:"Chicken Nuggets"});
  expect(usda).toHaveLength(1);                      // the archived record is dropped
  expect(usda[0].reason).not.toContain("<");
  expect(usda[0].title).toContain("Acme Foods & Sons Recalls");
  expect(usda[0]).toMatchObject({ source: "USDA", date: "2026-12-02", classification: "Class I", number: "031-2026" });
  expect(FSIS_URL).toBe("https://www.fsis.usda.gov/fsis/api/recall/v/1?field_archive_recall=0");
});

test("the headline never reads an outage as no match", () => {
  const fda = parseFda(fixtureFda, { brand: "Acme", name: "Peanut Butter Cups" });
  const ok0: SourceResult = { source: "FDA", status: "ok", hits: [] };
  const err: SourceResult = { source: "USDA", status: "error" };
  expect(recallHeadline([ok0, {source:"USDA", status:"ok", hits:[]}], "3:10 PM").text).toBe("No match found in FDA or USDA lists as of 3:10 PM");
  expect(recallHeadline([ok0, err], "3:10 PM")).toEqual({kind:"partial", text:"No match found in the FDA list as of 3:10 PM. Couldn't check USDA right now."});
  expect(recallHeadline([{source:"FDA", status:"error"}, err], "3:10 PM").text).toBe("Couldn't check FDA or USDA right now.");
  expect(recallHeadline([{source:"FDA", status:"ok", hits:[fda[0]]}, err], "3:10 PM").kind).toBe("match");
  expect(recallHeadline([{ source: "FDA", status: "ok", hits: [fda[0]] }, { source: "USDA", status: "ok", hits: [] }], "3:10 PM").text).toBe(
    "Possible recall match",
  );
  expect(recallHeadline([{ source: "FDA", status: "ok", hits: [fda[0]] }, err], "3:10 PM").text).toBe(
    "Possible recall match. Couldn't check USDA right now.",
  );
});

const acmeCups = { brand: "Acme", name: "Peanut Butter Cups" };
const viaFetch = (fake: typeof fetch) =>
  checkRecalls(acmeCups, { fda: () => fdaHits(acmeCups, { fetchImpl: fake }), fsis: () => fsisActive(fake) });

test("checkRecalls: FDA's 404 means zero hits, a USDA refusal is an error, and neither sinks the other", async () => {
  const fake = (async (url: string | URL | Request) =>
    String(url).startsWith("https://api.fda.gov")
      ? json({ error: { code: "NOT_FOUND" } }, 404)
      : new Response("Access Denied", { status: 403 })) as typeof fetch;
  expect(await viaFetch(fake)).toEqual([
    { source: "FDA", status: "ok", hits: [] },
    { source: "USDA", status: "error" },
  ]);
});

test("checkRecalls: matching hits come back per source", async () => {
  const fake = (async (url: string | URL | Request) =>
    String(url).startsWith("https://api.fda.gov") ? json(fixtureFda) : json(fixtureFsis)) as typeof fetch;
  const [fda, usda] = await viaFetch(fake);
  expect(fda.status === "ok" && fda.hits.map((h) => h.number)).toEqual(["F-0123-2027"]);
  expect(usda).toEqual({ source: "USDA", status: "ok", hits: [] });
});

test("checkRecalls: a body that isn't the expected JSON is an error, not zero hits", async () => {
  const fake = (async () => new Response("<html>blocked</html>", { status: 200 })) as typeof fetch;
  expect(await viaFetch(fake)).toEqual([
    { source: "FDA", status: "error" },
    { source: "USDA", status: "error" },
  ]);
});

test("fsisActive keeps only the fields the matcher needs and shortens long summaries", async () => {
  const fake = (async () => json(fixtureFsis)) as typeof fetch;
  const list = await fsisActive(fake);
  expect(list).toHaveLength(3);
  expect(Object.keys(list[0])).not.toContain("field_states");
  expect(String(list[0].field_summary)).not.toContain("<");
});
