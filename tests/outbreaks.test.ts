import { expect, test } from "vitest";
import { CDC_LIST_FALLBACK, CDC_PAGE, cdcNotices, listUrlFromPage, matchNotices, outbreakHeadline, parseCdcList, type Notice } from "@/lib/outbreaks";

const now = new Date("2026-12-17T12:00:00Z");

// Rows copied from CDC's list as it stood on 16 Dec 2026, plus older ones to test the cut-off.
const csv = `Contaminated Food,Germ,Year
"<a href=""/salmonella/outbreaks/oysters-10-26/index.html"">Raw Oysters</a>",<em>Salmonella</em> Telelkebir ,2026
"<a href=""/ecoli/outbreaks/raw-milk-cheese-09-26/index.html"">Raw Milk Cheese</a>",<em>E. coli</em> O26,2026
"<a href=""/ecoli/outbreaks/alfalfa-sprouts-08-26/index.html"">Alfalfa Sprouts</a>","<em>E. coli O26:H11, O103:H25, and O168:H8 and Salmonella Agona</em>",2026
"<a href=""/cyclosporiasis/outbreaks/07-26/index.html"">Iceberg Lettuce</a>",<em>Cyclospora</em>,2026
"<a href=""/botulism/outbreaks-investigations/infant-formula-june-2026/index.html"">Powdered Infant Formula</a>",<em>Clostridium botulinum</em>,2026
"<a href=""/listeria/outbreaks/soft-cheese-06-26/index.html"">Requeson/Soft Ricotta Cheese</a>",<em>Listeria</em> monocytogenes,2026
"<a href=""/salmonella/outbreaks/moringa-05-26/index.html"">Moringa Capsules</a>",<em>Salmonella</em> Typhimurium,2026
"<a href=""/salmonella/outbreaks/supergreenssupplementpowders-1-26/index.html"">Super Greens Supplement Powders</a>",<em>Salmonella</em> Typhimurium,2026
"<a href=""/salmonella/outbreaks/oysters-12-25/index.html"">Raw Oysters</a>",<em>Salmonella</em> Telelkebir,2025
"<a href=""/listeria/outbreaks/peaches-11-23/index.html"">Peaches, Nectarines, and Plums</a>",<em>Listeria monocytogenes</em>,2023
"<a href=""/ecoli/outbreaks/e-coli-o121.html"">Organic Carrots</a>",<em>E. coli</em> O121,2024
`;
const all = parseCdcList(csv, now);

test("reads the food, germ, month and link of each recent notice from CDC's list", () => {
  expect(all.map((n) => n.food)).toEqual(["Raw Oysters", "Raw Milk Cheese", "Alfalfa Sprouts", "Iceberg Lettuce", "Powdered Infant Formula", "Requeson/Soft Ricotta Cheese"]);
  expect(all[0]).toEqual({ food: "Raw Oysters", germ: "Salmonella Telelkebir", when: "Oct 2026", url: "https://www.cdc.gov/salmonella/outbreaks/oysters-10-26/index.html" });
  expect(all[2].germ).toBe("E. coli O26:H11, O103:H25, and O168:H8 and Salmonella Agona");   // a quoted cell with commas
  expect(all[3].when).toBe("Jul 2026");                                                      // /07-26/ with no name before it
  expect(all[4].when).toBe("Jun 2026");                                                      // june-2026
});

test("a notice older than six months is left out, and an undated one counts by its year", () => {
  expect(all.map((n) => n.food)).not.toContain("Moringa Capsules");        // May 2026, seven months back
  expect(all.map((n) => n.food)).not.toContain("Organic Carrots");         // no date in the link, year 2024
  const january = new Date("2027-01-10T12:00:00Z");
  expect(parseCdcList(csv, january).map((n) => n.when)).toEqual(["Oct 2026", "Sep 2026", "Aug 2026", "Jul 2026"]);
  const undated = `Contaminated Food,Germ,Year\n"<a href=""/ecoli/outbreaks/e-coli-o121.html"">Organic Carrots</a>",<em>E. coli</em> O121,2026\n`;
  expect(parseCdcList(undated, now)).toEqual([{ food: "Organic Carrots", germ: "E. coli O121", when: "2026", url: "https://www.cdc.gov/ecoli/outbreaks/e-coli-o121.html" }]);
});

test("a list that isn't CDC's table throws, so a changed page is never read as no notices", () => {
  expect(() => parseCdcList("<html><body>redesigned</body></html>", now)).toThrow();
  expect(() => parseCdcList("Food,Bug,When\nOysters,Salmonella,2026\n", now)).toThrow();
  expect(() => parseCdcList("Contaminated Food,Germ,Year\n", now)).toThrow();
  // A recent row with no readable food name means the format moved.
  expect(() => parseCdcList(`Contaminated Food,Germ,Year\n"<a href=""/x-11-26/index.html""></a>",Salmonella,2026\n`, now)).toThrow();
  // Every notice being old is a real answer, not a failure.
  expect(parseCdcList(`Contaminated Food,Germ,Year\n"<a href=""/x-11-23/index.html"">Peaches</a>",Listeria,2023\n`, now)).toEqual([]);
});

test("links stay on cdc.gov", () => {
  const evil = `Contaminated Food,Germ,Year\n"<a href=""https://example.com/x-11-26/"">Oysters</a>",Salmonella,2026\n"<a href=""javascript:alert(1)"">Clams</a>",Vibrio,2026\n`;
  expect(parseCdcList(evil, now).map((n) => n.url)).toEqual([CDC_PAGE, CDC_PAGE]);
});

const named = (name: string, text = "") => matchNotices(all, name, text).map((n) => n.food);
const one = (food: string): Notice[] => [{ food, germ: "", when: "2026", url: CDC_PAGE }];

test("a product matches by its name on the food itself, whatever describes it", () => {
  expect(named("Smoked Oysters")).toEqual(["Raw Oysters"]);
  expect(named("Whole Milk Ricotta Cheese")).toEqual(["Requeson/Soft Ricotta Cheese"]);
  expect(named("Reques\u00f3n")).toEqual(["Requeson/Soft Ricotta Cheese"]);
  expect(named("Raw Milk Cheddar Cheese")).toEqual(["Raw Milk Cheese"]);       // for milk and cheese, the name has to say raw
  expect(matchNotices(one("Shell Eggs"), "Grade A Large Eggs", "")).toHaveLength(1);
  expect(matchNotices(one("Organic Carrots"), "Baby carrots", "")).toHaveLength(1);
  expect(matchNotices(one("Cookies"), "Chocolate chip cookie", "")).toHaveLength(1);
  expect(matchNotices(one("Peaches, Nectarines, and Plums"), "Plum jam", "")).toHaveLength(1);
  expect(matchNotices(one("Ready-to-Eat Foods"), "Ready to eat food", "ready to eat food")).toEqual([]);   // names no food to match on
});

test("an ingredient list matches only when it names the food as the notice does", () => {
  // Real case: Doritos list milk and cheese, and were matched to the raw milk cheese notice.
  const doritos = "CORN, VEGETABLE OIL, CHEDDAR CHEESE (MILK, CHEESE CULTURES, SALT, ENZYMES), WHEY, BUTTERMILK";
  expect(named("Nacho Cheese", doritos)).toEqual([]);
  expect(named("Farmhouse Cheddar", "Raw milk, salt, cheese cultures")).toEqual(["Raw Milk Cheese"]);
  expect(named("Farmhouse Cheddar", "Unpasteurized milk, salt, cheese cultures")).toEqual(["Raw Milk Cheese"]);
  // An egg in the ingredients is not a carton of shell eggs.
  expect(matchNotices(one("Shell Eggs"), "Chocolate Chip Cookies", "flour, sugar, eggs, butter")).toEqual([]);
  expect(matchNotices(one("Frozen Blueberries"), "Lemon Loaf", "flour, blueberries, sugar")).toEqual([]);
  // Describing words that don't change what the food is are dropped on both sides.
  expect(named("Garden Salad Kit", "Romaine and iceberg lettuce, carrots")).toEqual(["Iceberg Lettuce"]);
  expect(named("Garden Salad Kit", "Romaine lettuce, carrots")).toEqual([]);
  expect(matchNotices(one("Fresh Basil"), "Pesto", "tomatoes, basil, olive oil")).toHaveLength(1);
  expect(matchNotices(one("Ground Beef"), "Burger", "beef patty, bun")).toHaveLength(1);
  expect(matchNotices(one("Meats Sliced at Delis"), "Club Sandwich", "deli meat, turkey")).toHaveLength(1);
});

test("the headline separates no match, nothing recent, name-only and unreachable", () => {
  expect(outbreakHeadline("ok", 6, 0, "3:10 PM")).toBe("No recent CDC outbreak notice names a food in this item, as of 3:10 PM");
  expect(outbreakHeadline("ok", 6, 0, "3:10 PM", true)).toBe("No recent CDC outbreak notice names a food in this product's name, as of 3:10 PM. The ingredients weren't checked.");
  expect(outbreakHeadline("ok", 0, 0, "3:10 PM")).toBe("CDC's list shows no outbreak notice from the last 6 months, as of 3:10 PM");
  expect(outbreakHeadline("error", 0, 0, "3:10 PM")).toBe("Couldn't check CDC right now.");
  expect(outbreakHeadline("ok", 6, 1, "3:10 PM")).toBe("A recent CDC outbreak notice names a food in this item, as of 3:10 PM");
  expect(outbreakHeadline("ok", 6, 2, "3:10 PM")).toBe("2 recent CDC outbreak notices name a food in this item, as of 3:10 PM");
});

test("the list's address is read from CDC's page", () => {
  const page = `<div class="cdc-datatable-module" data-id="67795" data-file="/foodborne-outbreaks/media/files/2027/01/outbreak-list.csv" data-pagesize="10"></div>`;
  expect(listUrlFromPage(page)).toBe("https://www.cdc.gov/foodborne-outbreaks/media/files/2027/01/outbreak-list.csv");
  expect(listUrlFromPage("<html>no table here</html>")).toBeNull();
  expect(listUrlFromPage(`<div data-file="https://example.com/list.csv"></div>`)).toBeNull();
});

test("cdcNotices finds the list through the page, falls back to the known address, and throws on an outage", async () => {
  const seen: string[] = [];
  const viaPage = (async (url: string | URL | Request) => {
    seen.push(String(url));
    return String(url) === CDC_PAGE
      ? new Response(`<div data-file="/foodborne-outbreaks/media/files/2027/01/outbreak-list.csv"></div>`, { status: 200 })
      : new Response(csv, { status: 200 });
  }) as typeof fetch;
  expect(await cdcNotices(viaPage, now)).toHaveLength(6);
  expect(seen).toEqual([CDC_PAGE, "https://www.cdc.gov/foodborne-outbreaks/media/files/2027/01/outbreak-list.csv"]);

  const pageDown = (async (url: string | URL | Request) =>
    String(url) === CDC_PAGE ? new Response("no", { status: 503 }) : new Response(csv, { status: 200 })) as typeof fetch;
  expect(await cdcNotices(pageDown, now)).toHaveLength(6);
  expect(CDC_LIST_FALLBACK).toBe("https://www.cdc.gov/foodborne-outbreaks/media/files/2024/04/full-outbreak-list.csv");

  await expect(cdcNotices((async () => new Response("no", { status: 503 })) as typeof fetch, now)).rejects.toThrow("unreachable");
  await expect(
    cdcNotices((async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch, now),
  ).rejects.toThrow("unreachable");
  await expect(cdcNotices((async () => new Response("<html>challenge</html>", { status: 200 })) as typeof fetch, now)).rejects.toThrow();
});

test("a CDC failure says which step failed and how", async () => {
  const blocked = (async () => new Response("<html>Access Denied</html>", { status: 403 })) as typeof fetch;
  await expect(cdcNotices(blocked, now)).rejects.toThrow(/unreachable: HTTP 403.*page: .*HTTP 403/);
});

test("digits in an old notice's address are not mistaken for a recent month", () => {
  // Real row: a 2013 notice whose address ends in a day, 03-31, not a month and year.
  const old = `Contaminated Food,Germ,Year\n"<a href=""/hepatitis/Outbreaks/2013/A1b-03-31/index.html"">Pomegranate Seeds</a>",Hepatitis A,2013\n`;
  expect(parseCdcList(old, now)).toEqual([]);
  // A date in the address that is still in the future can't be when the notice was posted.
  const future = `Contaminated Food,Germ,Year\n"<a href=""/x/outbreaks/eggs-03-27/index.html"">Eggs</a>",Salmonella,2026\n`;
  expect(parseCdcList(future, now).map((n) => n.when)).toEqual(["2026"]);
});
