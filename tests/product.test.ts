import { expect, test } from "vitest";
import { candidateCodes, fetchProduct, normalizeCode, parseOffProduct } from "@/lib/product";

test("normalizeCode strips spaces and hyphens and rejects anything that isn't a barcode", () => {
  expect(normalizeCode("0 28400-09089 6")).toBe("028400090896");
  expect(normalizeCode("12345")).toBeNull();
  expect(normalizeCode("02840009089X")).toBeNull();
});

test("candidateCodes retries a 12-digit code with a leading zero", () => {
  expect(candidateCodes("028400090896")).toEqual(["028400090896","0028400090896"]);
  expect(candidateCodes("0028400090896")).toEqual(["0028400090896"]);
});

test("parseOffProduct reads name, first brand and English ingredients", () => {
  const found = parseOffProduct("028400090896", {product:{product_name:"Cool Ranch Tortilla Chips", brands:"Doritos, Frito-Lay", ingredients_text:"Ma\u00efs", ingredients_text_en:"Corn, vegetable oil, salt"}});
  expect(found).toEqual({status:"found", code:"028400090896", name:"Cool Ranch Tortilla Chips", brand:"Doritos", ingredients:"Corn, vegetable oil, salt", url:"https://world.openfoodfacts.org/product/028400090896"});
});

test("parseOffProduct separates no-ingredients from not-found", () => {
  expect(parseOffProduct("1", {product:{product_name:"Mystery Bar", brands:"Acme"}}).status).toBe("no_ingredients");
  expect(parseOffProduct("1", {status:"failure"}).status).toBe("not_found");
  expect(parseOffProduct("1", null).status).toBe("not_found");
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

test("fetchProduct retries with a leading zero after a 404 and identifies the app", async () => {
  const seen: { url: string; ua: string }[] = [];
  const fake = (async (url: string | URL | Request, init?: RequestInit) => {
    seen.push({ url: String(url), ua: String((init?.headers as Record<string, string>)["User-Agent"]) });
    return String(url).includes("/0028400090896")
      ? json({ product: { product_name: "Cool Ranch", brands: "Doritos", ingredients_text: "Corn" } })
      : json({ status: "failure" }, 404);
  }) as typeof fetch;
  const p = await fetchProduct("028400090896", fake);
  expect(p.status).toBe("found");
  expect(p.code).toBe("0028400090896");
  expect(seen.map((s) => s.url.split("?")[0])).toEqual([
    "https://world.openfoodfacts.org/api/v3/product/028400090896",
    "https://world.openfoodfacts.org/api/v3/product/0028400090896",
  ]);
  expect(seen[0].ua).toContain("food-scanner");
});

test("fetchProduct reports not found when no candidate exists", async () => {
  const p = await fetchProduct("028400090896", (async () => json({ status: "failure" }, 404)) as typeof fetch);
  expect(p.status).toBe("not_found");
  expect(p.code).toBe("028400090896");
});

test("fetchProduct throws when Open Food Facts is down, so an outage is never read as not found", async () => {
  await expect(fetchProduct("028400090896", (async () => json({}, 503)) as typeof fetch)).rejects.toThrow("unreachable");
  await expect(
    fetchProduct("028400090896", (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch),
  ).rejects.toThrow("unreachable");
});
