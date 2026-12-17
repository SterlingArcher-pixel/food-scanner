import { expect, test } from "vitest";
import { cdcNotices, matchNotices, outbreakHeadline, parseCdcNotices } from "@/lib/outbreaks";

const now = new Date("2026-12-17T12:00:00Z");
const html = `<h2>Outbreak notices</h2><ul>
 <li><a href="/salmonella/outbreaks/cucumbers-11-26/index.html">Salmonella Outbreak Linked to Cucumbers</a></li>
 <li><a href="https://www.cdc.gov/listeria/outbreaks/delimeats-10-26/index.html"><span>Listeria Outbreak Linked to Meats Sliced at Delis</span></a></li>
 <li><a href="/about/index.html">About outbreaks</a></li></ul>
<h2>Selected outbreak notices since 2006</h2>
<table><tr><td><a href="/salmonella/outbreaks/onions-10-21/index.html">Salmonella Outbreak Linked to Onions</a></td></tr></table>`;
const n = parseCdcNotices(html, now);

test("reads current notice titles, foods and absolute links, and ignores other links and past notices", () => {
  expect(n.map(x => x.title)).toEqual(["Salmonella Outbreak Linked to Cucumbers","Listeria Outbreak Linked to Meats Sliced at Delis"]);
  expect(n[0]).toEqual({title:"Salmonella Outbreak Linked to Cucumbers", foods:["cucumber"], url:"https://www.cdc.gov/salmonella/outbreaks/cucumbers-11-26/index.html"});
  expect(n[1].foods).toEqual(["meat"]);
});

test("drops notices older than 12 months, reads the older title format, and survives a redesign", () => {
  expect(parseCdcNotices(`<a href="/x-10-21/index.html">Salmonella Outbreak Linked to Onions</a>`, now)).toEqual([]);   // older than 12 months
  expect(parseCdcNotices(`<a href="/y">Food Safety Alert: Peaches, Nectarines, and Plums</a>`, now)[0].foods).toEqual(["peach","nectarine","plum"]);
  expect(parseCdcNotices("<html><body>redesigned</body></html>", now)).toEqual([]);
});

test("a notice matches when a food it names is in the text", () => {
  expect(matchNotices(n, "Mini cucumbers, vinegar, salt").map(x => x.foods[0])).toEqual(["cucumber"]);
  expect(matchNotices(n, "Tomatoes, basil")).toEqual([]);
});

test("the headline separates no match, unreadable and unreachable", () => {
  expect(outbreakHeadline("ok", 2, 0, "3:10 PM")).toBe("No current CDC notice names a food in this item, as of 3:10 PM");
  expect(outbreakHeadline("ok", 0, 0, "3:10 PM")).toBe("No notices could be read from CDC's page. Check it yourself.");
  expect(outbreakHeadline("error", 0, 0, "3:10 PM")).toBe("Couldn't check CDC right now.");
  expect(outbreakHeadline("ok", 2, 1, "3:10 PM")).toBe("A current CDC outbreak notice names a food in this item");
  expect(outbreakHeadline("ok", 3, 2, "3:10 PM")).toBe("2 current CDC outbreak notices name a food in this item");
});

test("cdcNotices throws when CDC can't be reached, so an outage is never read as no notices", async () => {
  expect(await cdcNotices((async () => new Response(html, { status: 200 })) as typeof fetch, now)).toHaveLength(2);
  await expect(cdcNotices((async () => new Response("no", { status: 503 })) as typeof fetch, now)).rejects.toThrow("unreachable");
  await expect(
    cdcNotices((async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch, now),
  ).rejects.toThrow("unreachable");
});

test("foods keep multi-word phrases and drop source-unknown notices", () => {
  const a = (t: string) => parseCdcNotices(`<a href="/z">${t}</a>`, now).map((x) => x.foods);
  expect(a("Food Safety Alert: Raw Cookie Dough")).toEqual([["raw cookie dough"]]);
  expect(a("E. coli Outbreak Linked to Onions Served at McDonald&#039;s")).toEqual([["onion"]]);
  expect(a("Investigation Notice: Unknown Food Source")).toEqual([]);
  expect(matchNotices(parseCdcNotices(`<a href="/z">Food Safety Alert: Raw Cookie Dough</a>`, now), "Chocolate chip cookie dough, raw").length).toBe(1);
});
