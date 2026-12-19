import { expect, test } from "vitest";
import { lookupProduct } from "@/lib/lookup";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const usdaHit = { foods: [{ fdcId: 2646169, dataType: "Branded", gtinUpc: "028400199148", description: "CLASSIC POTATO CHIPS, CLASSIC", brandName: "LAY'S", publishedDate: "2023-09-14", ingredients: "POTATOES, VEGETABLE OIL, AND SALT." }] };
const noList = { status: "no_ingredients", code: "028400199148", name: "Classic", brand: "Lay's", ingredients: "", url: "https://world.openfoodfacts.org/product/028400199148" };

/** A stand-in for the app's own server and for USDA, recording what was asked. */
function world(server: () => Response, usda: () => Response) {
  const asked: string[] = [];
  const fetchImpl = (async (url: string | URL | Request) => {
    asked.push(String(url).startsWith("/api/") ? "server" : "usda");
    return String(url).startsWith("/api/") ? server() : usda();
  }) as typeof fetch;
  return { asked, fetchImpl };
}

test("something that isn't a barcode never leaves the phone", async () => {
  const w = world(() => json({}), () => json({}));
  expect(await lookupProduct("12-34", w.fetchImpl)).toEqual({ outcome: "bad_code" });
  expect(w.asked).toEqual([]);
});

test("a product the server found with ingredients is used as it is", async () => {
  const found = { ...noList, status: "found", ingredients: "Potatoes, oil, salt" };
  const w = world(() => json(found), () => json(usdaHit));
  expect(await lookupProduct("0 28400-19914 8", w.fetchImpl)).toEqual({ outcome: "found", product: found });
  expect(w.asked).toEqual(["server"]);
});

test("when the server has the product but no ingredient list and hasn't asked USDA, the phone asks USDA", async () => {
  const w = world(() => json({ ...noList, usda: "not_asked" }), () => json(usdaHit));
  const r = await lookupProduct("028400199148", w.fetchImpl);
  expect(r.outcome).toBe("found_usda");
  expect(r.product).toMatchObject({ status: "found", name: "Classic", brand: "Lay's", ingredients: "POTATOES, VEGETABLE OIL, AND SALT.", source: "usda", listed: "2023-09-14" });
  expect(w.asked).toEqual(["server", "usda"]);
});

test("when USDA turns the phone away too, the product is kept and the screen says there is no ingredient list", async () => {
  const w = world(() => json({ ...noList, usda: "error" }), () => json({ error: { code: "OVER_RATE_LIMIT" } }, 429));
  expect(await lookupProduct("028400199148", w.fetchImpl)).toEqual({ outcome: "no_ingredients", product: { ...noList, usda: "error" } });
});

test("when the server already asked USDA and it had nothing, the phone doesn't ask again", async () => {
  const w = world(() => json({ status: "not_found", code: "028400199148", name: "", brand: "", ingredients: "", url: "", usda: "none" }), () => json(usdaHit));
  expect(await lookupProduct("028400199148", w.fetchImpl)).toEqual({ outcome: "not_found" });
  expect(w.asked).toEqual(["server"]);
});

test("a product the server filled in from USDA is reported as coming from USDA", async () => {
  const fromUsda = { ...noList, status: "found", ingredients: "POTATOES", source: "usda", listed: "2023-09-14", usda: "found" };
  const w = world(() => json(fromUsda), () => json(usdaHit));
  expect((await lookupProduct("028400199148", w.fetchImpl)).outcome).toBe("found_usda");
  expect(w.asked).toEqual(["server"]);
});

test("when the server can't be reached, USDA can still answer; if it can't either, that is an outage, not a missing product", async () => {
  const up = world(() => json({ error: "unreachable" }, 502), () => json(usdaHit));
  expect(await lookupProduct("028400199148", up.fetchImpl)).toMatchObject({ outcome: "found_usda", product: { name: "CLASSIC POTATO CHIPS, CLASSIC", source: "usda" } });
  const down = world(() => json({ error: "unreachable" }, 502), () => json({}, 503));
  expect(await lookupProduct("028400199148", down.fetchImpl)).toEqual({ outcome: "unreachable" });
});

test("a supplement the server found in NIH's label database is reported as coming from there", async () => {
  const nih = { status: "found", code: "708118010804", name: "St. John's Wort", brand: "Vitanica", ingredients: "St. John's wort flower extract.", url: "https://dsld.od.nih.gov/label/33884", source: "dsld", listed: "2014-06-25", usda: "none", nih: "found" };
  const w = world(() => json(nih), () => json(usdaHit));
  expect(await lookupProduct("708118010804", w.fetchImpl)).toEqual({ outcome: "found_dsld", product: nih });
  expect(w.asked).toEqual(["server"]);
});
