import { expect, test } from "vitest";
import { fdcSearchUrl, fetchFdc, parseFdc, withUsda } from "@/lib/fdc";
import type { ProductInfo } from "@/lib/product";

// Shaped like USDA FoodData Central's answer on 18 Dec 2026 for a bag of Lay's Classic.
const lays = {
  totalHits: 2,
  foods: [
    { fdcId: 1111111, dataType: "Branded", gtinUpc: "028400199148", description: "CLASSIC POTATO CHIPS, CLASSIC", brandOwner: "Frito-Lay Company", brandName: "LAY'S", publishedDate: "2021-03-19", ingredients: "POTATOES, VEGETABLE OIL, SALT. OLD LISTING" },
    { fdcId: 2646169, dataType: "Branded", gtinUpc: "00028400199148", description: "CLASSIC POTATO CHIPS, CLASSIC", brandOwner: "Frito-Lay Company", brandName: "LAY'S", publishedDate: "2023-09-14", ingredients: "POTATOES, VEGETABLE OIL (CANOLA, CORN, SOYBEAN, AND/OR SUNFLOWER OIL), AND SALT." },
    { fdcId: 999, dataType: "Branded", gtinUpc: "028400000000", description: "SOMETHING ELSE", brandOwner: "Other", publishedDate: "2024-01-01", ingredients: "WATER" },
  ],
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

test("the search asks for the 12-digit form of the barcode, branded foods only", () => {
  expect(fdcSearchUrl("0028400199148")).toBe("https://api.nal.usda.gov/fdc/v1/foods/search?query=028400199148&dataType=Branded&pageSize=10");
  expect(fdcSearchUrl("028400199148")).toContain("query=028400199148&");
  expect(fdcSearchUrl("3017620422003")).toContain("query=3017620422003&");
});

test("the newest listing with this exact barcode is used, whatever zeros lead it", () => {
  expect(parseFdc("028400199148", lays)).toEqual({
    name: "CLASSIC POTATO CHIPS, CLASSIC",
    brand: "LAY'S",
    ingredients: "POTATOES, VEGETABLE OIL (CANOLA, CORN, SOYBEAN, AND/OR SUNFLOWER OIL), AND SALT.",
    listed: "2023-09-14",
    url: "https://fdc.nal.usda.gov/food-details/2646169/nutrients",
  });
  expect(parseFdc("0028400199148", lays)?.listed).toBe("2023-09-14");
  expect(parseFdc("012345678905", lays)).toBeNull();                       // another product's barcode
  expect(parseFdc("028400199148", { totalHits: 0, foods: [] })).toBeNull();
  // A listing with no ingredient list is no use here.
  expect(parseFdc("028400199148", { foods: [{ fdcId: 1, gtinUpc: "028400199148", description: "CHIPS", ingredients: "" }] })).toBeNull();
  expect(() => parseFdc("028400199148", "<html>blocked</html>")).toThrow();
  expect(() => parseFdc("028400199148", { error: { code: "OVER_RATE_LIMIT" } })).toThrow();
});

test("a refusal or a rate limit throws, so it is never read as USDA having nothing", async () => {
  const limited = (async () => json({ error: { code: "OVER_RATE_LIMIT" } }, 429)) as typeof fetch;
  await expect(fetchFdc("028400199148", { apiKey: "DEMO_KEY", fetchImpl: limited })).rejects.toThrow(/unreachable: HTTP 429/);
  const down = (async () => {
    throw new TypeError("fetch failed");
  }) as typeof fetch;
  await expect(fetchFdc("028400199148", { apiKey: "DEMO_KEY", fetchImpl: down })).rejects.toThrow(/unreachable/);
});

test("USDA turning a good search away is asked again, and a rate limit never is", async () => {
  // USDA's service refuses good searches with a 400 page in bursts, seen on the live site on 28 December 2026.
  const run = async (statuses: number[]) => {
    let asked = 0;
    const fake = (async () => {
      const status = statuses[asked++] ?? 500;
      return status === 200 ? json(lays) : new Response("<html>400 Bad Request</html>", { status });
    }) as typeof fetch;
    const got = await fetchFdc("028400199148", { apiKey: "my-own-key", fetchImpl: fake }).then((r) => r?.brand, (e: Error) => e.message.slice(0, 21));
    return { got, asked };
  };
  expect(await run([400, 200])).toEqual({ got: "LAY'S", asked: 2 });
  expect(await run([400, 502, 200])).toEqual({ got: "LAY'S", asked: 3 });
  expect(await run([400, 400, 400, 200])).toEqual({ got: "unreachable: HTTP 400", asked: 3 });
  expect(await run([429, 200])).toEqual({ got: "unreachable: HTTP 429", asked: 1 });
  expect(await run([403, 200])).toEqual({ got: "unreachable: HTTP 403", asked: 1 });
});

test("the public demo key rides in the address, and a private key rides in a header", async () => {
  const seen: { url: string; key: string | null }[] = [];
  const fake = (async (url: string | URL | Request, init?: RequestInit) => {
    seen.push({ url: String(url), key: new Headers(init?.headers).get("x-api-key") });
    return json(lays);
  }) as typeof fetch;
  expect((await fetchFdc("028400199148", { apiKey: "DEMO_KEY", fetchImpl: fake }))?.brand).toBe("LAY'S");
  await fetchFdc("028400199148", { apiKey: "my-own-key", fetchImpl: fake });
  expect(seen[0]).toEqual({ url: "https://api.nal.usda.gov/fdc/v1/foods/search?query=028400199148&dataType=Branded&pageSize=10&api_key=DEMO_KEY", key: null });
  expect(seen[1].url).not.toContain("my-own-key");
  expect(seen[1].key).toBe("my-own-key");
});

const offNoList: ProductInfo = { status: "no_ingredients", code: "028400199148", name: "Classic", brand: "Lay's", ingredients: "", url: "https://world.openfoodfacts.org/product/028400199148" };

test("USDA's ingredient list fills in what Open Food Facts lacked, keeping the name already found", () => {
  const merged = withUsda(offNoList, parseFdc("028400199148", lays));
  expect(merged).toEqual({
    status: "found",
    code: "028400199148",
    name: "Classic",
    brand: "Lay's",
    ingredients: "POTATOES, VEGETABLE OIL (CANOLA, CORN, SOYBEAN, AND/OR SUNFLOWER OIL), AND SALT.",
    url: "https://fdc.nal.usda.gov/food-details/2646169/nutrients",
    source: "usda",
    listed: "2023-09-14",
  });
  const unknown: ProductInfo = { status: "not_found", code: "028400199148", name: "", brand: "", ingredients: "", url: "" };
  expect(withUsda(unknown, parseFdc("028400199148", lays))).toMatchObject({ status: "found", name: "CLASSIC POTATO CHIPS, CLASSIC", brand: "LAY'S", source: "usda" });
  expect(withUsda(offNoList, null)).toBe(offNoList);
});
