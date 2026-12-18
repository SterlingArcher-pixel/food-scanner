import { expect, test } from "vitest";
import { candidateCodes, fetchProduct, looksEnglish, normalizeCode, parseOffProduct } from "@/lib/product";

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

test("ingredients in another language are not handed to the English-only rules", () => {
  const es = parseOffProduct("7501", { product: { product_name: "Queso Fresco", brands: "La Vaquita", ingredients_text: "Leche cruda de vaca, sal, cuajo", ingredients_lc: "es", lc: "es", lang: "es" } });
  expect(es.status).toBe("other_language");
  expect(es.ingredients).toBe("");
  expect(es.name).toBe("Queso Fresco");
  // An English list wins when Open Food Facts has one, whatever the product's main language.
  const both = parseOffProduct("7501", { product: { product_name: "Queso Fresco", ingredients_text: "Leche, sal", ingredients_text_en: "Milk, salt", ingredients_lc: "es", lc: "es" } });
  expect(both).toMatchObject({ status: "found", ingredients: "Milk, salt" });
  // As Open Food Facts answered for a US product on 17 Dec 2026.
  const en = parseOffProduct("0028400090896", { product: { brands: "Doritos", ingredients_lc: "en", ingredients_text: "CORN, VEGETABLE OIL", ingredients_text_en: "CORN, VEGETABLE OIL", lang: "en", lc: "en", product_name: "Nacho Cheese" } });
  expect(en).toMatchObject({ status: "found", ingredients: "CORN, VEGETABLE OIL", brand: "Doritos" });
  // No language given: nothing says it isn't English.
  expect(parseOffProduct("1", { product: { product_name: "Bar", ingredients_text: "Oats, honey" } }).status).toBe("found");
});

test("an English ingredient list is used even when Open Food Facts tags it as another language", () => {
  // Real case: Cheerios are tagged "la". Here the English copy is missing, so only the text can tell.
  const tagged = parseOffProduct("016000275287", { product: { product_name: "Cheerios", ingredients_text: "Whole grain oats, corn starch, sugar, salt, tripotassium phosphate", ingredients_lc: "la", lc: "la", lang: "la" } });
  expect(tagged).toMatchObject({ status: "found", ingredients: "Whole grain oats, corn starch, sugar, salt, tripotassium phosphate" });
  expect(looksEnglish("Leche cruda de vaca, sal, cuajo")).toBe(false);
  expect(looksEnglish("Sucre, huile de palme, noisettes 13%, lait \u00e9cr\u00e9m\u00e9 en poudre, cacao maigre")).toBe(false);
  expect(looksEnglish("Water, salt")).toBe(true);
  expect(looksEnglish("Milk")).toBe(true);
});
