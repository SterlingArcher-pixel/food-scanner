import { expect, test } from "vitest";
import { dsldSearchUrl, fetchDsld, parseDsldLabel, parseDsldSearch, withDsld } from "@/lib/dsld";
import type { ProductInfo } from "@/lib/product";

/* The shape NIH's Dietary Supplement Label Database returns, with the values of a real label (id 33884). */
const search = { hits: [{ _index: "dsldnxt_labels", _id: "33884", _score: 16.8, _source: { fullName: "St. John's Wort", brandName: "Vitanica", offMarket: 0, entryDate: "2014-06-25" } }], stats: { count: 1 } };
const label = {
  id: 33884,
  fullName: "St. John's Wort",
  brandName: "Vitanica",
  upcSku: "7 08118 01080 4",
  offMarket: 0,
  entryDate: "2014-06-25",
  ingredientRows: [
    {
      order: 1, ingredientId: 1, description: null, notes: "standardized to 3% hypericins", quantity: [{ quantity: 300, unit: "mg" }],
      nestedRows: [], name: "St. John's wort flower extract", category: "botanical", ingredientGroup: "St. John's Wort", uniiCode: null, alternateNames: [],
      forms: [{ order: 1, ingredientId: 2, prefix: null, percent: 3, name: "Hypericins", category: "non-nutrient/non-botanical", ingredientGroup: "Hypericin", uniiCode: null }],
    },
  ],
  otheringredients: {
    text: null,
    ingredients: [
      { order: 1, name: "vegetarian capsule", category: "other", forms: [{ order: 1, name: "Cellulose" }, { order: 2, name: "Water" }] },
      { order: 2, name: "L-Leucine", category: "amino acid", forms: [] },
    ],
  },
  statements: [{ type: "Precautions re: All Other", notes: "Do not take with grapefruit juice or Schisandra." }],
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

test("the search asks for the barcode in its 12-digit form, on and off the market", () => {
  expect(dsldSearchUrl("0708118010804")).toBe("https://api.ods.od.nih.gov/dsld/v9/search-filter?q=708118010804&size=5&status=2");
  expect(dsldSearchUrl("708118010804")).toBe(dsldSearchUrl("0708118010804"));
});

test("search hits give label ids, and a body that isn't a search result is an error, not an empty answer", () => {
  expect(parseDsldSearch(search)).toEqual(["33884"]);
  expect(parseDsldSearch({ hits: [], stats: { count: 0 } })).toEqual([]);
  expect(() => parseDsldSearch({ message: "Forbidden" })).toThrow();
  expect(() => parseDsldSearch("<html>")).toThrow();
});

test("a label becomes a product: active ingredients with their forms, then the other ingredients", () => {
  const p = parseDsldLabel("708118010804", label);
  expect(p).toEqual({
    name: "St. John's Wort",
    brand: "Vitanica",
    ingredients: "St. John's wort flower extract (Hypericins). Other ingredients: vegetarian capsule (Cellulose, Water), L-Leucine.",
    listed: "2014-06-25",
    offMarket: false,
    url: "https://dsld.od.nih.gov/label/33884",
  });
});

test("the label's cautions are not read as ingredients", () => {
  expect(parseDsldLabel("708118010804", label)?.ingredients).not.toMatch(/grapefruit|schisandra/i);
});

test("blends are opened up, so an herb listed inside one is still seen", () => {
  const blend = {
    ...label,
    ingredientRows: [
      { name: "Proprietary Blend", forms: [], nestedRows: [{ name: "Schisandra berry", forms: [{ name: "Schisandra chinensis" }], nestedRows: [] }, { name: "Ashwagandha root", forms: [], nestedRows: [] }] },
    ],
    otheringredients: { text: "Rice flour, gelatin.", ingredients: [] },
  };
  expect(parseDsldLabel("708118010804", blend)?.ingredients).toBe(
    "Proprietary Blend, Schisandra berry (Schisandra chinensis), Ashwagandha root. Other ingredients: Rice flour, gelatin.",
  );
});

test("a label is only used when its own barcode is the one that was scanned", () => {
  expect(parseDsldLabel("708118010805", label)).toBeNull();
  expect(parseDsldLabel("708118010804", { ...label, upcSku: "X000Z3YRM5" })).toBeNull();
  expect(parseDsldLabel("708118010804", { ...label, upcSku: null })).toBeNull();
  // A stock code that merely contains the same digits is not a barcode.
  expect(parseDsldLabel("708118010804", { ...label, upcSku: "X7081180108Z04" })).toBeNull();
  expect(parseDsldLabel("0708118010804", { ...label, upcSku: "708118010804" })?.name).toBe("St. John's Wort");
});

test("a label with no ingredients listed is not a find, and an off-market label says so", () => {
  expect(parseDsldLabel("708118010804", { ...label, ingredientRows: [], otheringredients: { text: null, ingredients: [] } })).toBeNull();
  expect(parseDsldLabel("708118010804", { ...label, offMarket: 1 })?.offMarket).toBe(true);
  expect(() => parseDsldLabel("708118010804", { error: "nope" })).toThrow();
});

test("looking a barcode up searches first, then opens the label to confirm the barcode", async () => {
  const asked: string[] = [];
  const fetchImpl = (async (url: string | URL | Request) => {
    asked.push(String(url));
    return String(url).includes("/search-filter") ? json(search) : json(label);
  }) as typeof fetch;
  const p = await fetchDsld("708118010804", { fetchImpl });
  expect(p?.name).toBe("St. John's Wort");
  expect(asked).toEqual([dsldSearchUrl("708118010804"), "https://api.ods.od.nih.gov/dsld/v9/label/33884"]);
});

test("no hits means NIH has nothing, and an outage is an error, never 'nothing'", async () => {
  const none = (async () => json({ hits: [], stats: { count: 0 } })) as typeof fetch;
  expect(await fetchDsld("708118010804", { fetchImpl: none })).toBeNull();
  const down = (async () => json({ message: "Service Unavailable" }, 503)) as typeof fetch;
  await expect(fetchDsld("708118010804", { fetchImpl: down })).rejects.toThrow(/unreachable/);
  const offline = (async () => {
    throw new TypeError("fetch failed");
  }) as typeof fetch;
  await expect(fetchDsld("708118010804", { fetchImpl: offline })).rejects.toThrow(/unreachable/);
  const labelDown = (async (url: string | URL | Request) => (String(url).includes("/search-filter") ? json(search) : json({}, 500))) as typeof fetch;
  await expect(fetchDsld("708118010804", { fetchImpl: labelDown })).rejects.toThrow(/unreachable/);
});

test("a search hit whose label carries a different barcode is passed over", async () => {
  const two = { hits: [{ _id: "1" }, { _id: "33884" }], stats: { count: 2 } };
  const fetchImpl = (async (url: string | URL | Request) => {
    const u = String(url);
    if (u.includes("/search-filter")) return json(two);
    return u.endsWith("/label/1") ? json({ ...label, id: 1, fullName: "Other", upcSku: "7 08118 99999 9" }) : json(label);
  }) as typeof fetch;
  expect((await fetchDsld("708118010804", { fetchImpl }))?.name).toBe("St. John's Wort");
});

test("NIH's ingredients fill a product in, keeping the name, brand and category tags already found", () => {
  const off: ProductInfo = { status: "no_ingredients", code: "708118010804", name: "SJW caps", brand: "", ingredients: "", url: "https://world.openfoodfacts.org/product/708118010804", tagged: [{ concept: "pate", name: "Pâté" }] };
  const p = parseDsldLabel("708118010804", { ...label, offMarket: 1 })!;
  expect(withDsld(off, p)).toEqual({
    status: "found", code: "708118010804", name: "SJW caps", brand: "Vitanica", ingredients: p.ingredients,
    url: "https://dsld.od.nih.gov/label/33884", source: "dsld", listed: "2014-06-25", offMarket: true, tagged: [{ concept: "pate", name: "Pâté" }],
  });
  expect(withDsld(off, null)).toBe(off);
});
