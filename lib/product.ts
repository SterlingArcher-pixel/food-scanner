/* Barcode handling and Open Food Facts product parsing. */
import { couldBeProduct, expandShortUpc } from "@/lib/barcode";
import { tagHits, type Tagged } from "@/lib/rules/off-tags";

export interface ProductInfo {
  /** other_language: an ingredient list exists, but not in English, so the rules can't read it. */
  status: "found" | "no_ingredients" | "other_language" | "not_found";
  code: string;
  name: string;
  brand: string;
  ingredients: string;
  url: string;
  /** Set when the ingredient list came from USDA FoodData Central or NIH's supplement label database instead of Open Food Facts. */
  source?: "usda" | "dsld";
  /** The date that listing was published or entered, YYYY-MM-DD. */
  listed?: string;
  /** Set when NIH marks the supplement label as no longer on the market. */
  offMarket?: true;
  /** Food-safety rules that the product's Open Food Facts categories and labels point at. */
  tagged?: Tagged[];
}

const OFF_API = "https://world.openfoodfacts.org/api/v3/product/";
const OFF_PAGE = "https://world.openfoodfacts.org/product/";
const OFF_FIELDS = "product_name,brands,ingredients_text,ingredients_text_en,ingredients_lc,lc,lang,categories_tags,labels_tags";
export const OFF_USER_AGENT = "food-scanner/0.1 (personal project)";

/**
 * Digits only, after dropping spaces and hyphens. Valid barcode lengths are 8, 12, 13 and 14, and the last digit has to
 * agree with the rest: a mistyped number could otherwise bring up a different product, with a different answer.
 */
export function normalizeCode(raw: string): string | null {
  const s = String(raw ?? "").replace(/[\s-]+/g, "");
  if (!/^\d+$/.test(s)) return null;
  return [8, 12, 13, 14].includes(s.length) && couldBeProduct(s) ? s : null;
}

/** A 12-digit UPC is often stored as 13 digits with a leading zero, and a short one under its full 12. */
export function candidateCodes(code: string): string[] {
  const full = expandShortUpc(code);
  if (full) return [code, full, "0" + full];
  return code.length === 12 ? [code, "0" + code] : [code];
}

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

/** Words that turn up in almost any English ingredient list. */
const ENGLISH = new Set([
  "water", "salt", "sugar", "flour", "oil", "milk", "wheat", "corn", "rice", "soy", "egg", "eggs", "butter", "cream",
  "cheese", "yeast", "starch", "syrup", "vinegar", "natural", "flavor", "flavors", "flavour", "contains", "less",
  "and", "with", "acid", "color", "powder", "oats", "whole", "grain", "enriched", "juice", "extract", "spices",
  "garlic", "onion", "tomato", "peanuts", "almonds", "cocoa", "chocolate", "vitamin", "iron", "dried", "modified",
  "vegetable", "sunflower", "honey", "beef", "chicken", "pork", "turkey", "fish", "potatoes", "beans", "pepper",
]);

/**
 * Open Food Facts sometimes tags an English list as another language. Two common English ingredient words
 * (one, in a very short list) are enough to treat the text as English.
 */
export function looksEnglish(text: string): boolean {
  const words = String(text || "").toLowerCase().match(/[a-z]+/g) || [];
  const hits = new Set(words.filter((w) => ENGLISH.has(w))).size;
  return hits >= 2 || (hits === 1 && words.length <= 3);
}

export function parseOffProduct(code: string, json: unknown): ProductInfo {
  const product =
    json && typeof json === "object" ? ((json as { product?: unknown }).product as Record<string, unknown> | undefined) : undefined;
  const name = product ? str(product.product_name) : "";
  const brand = product ? str(product.brands).split(",")[0].trim() : "";
  const english = product ? str(product.ingredients_text_en) : "";
  const main = product ? str(product.ingredients_text) : "";
  const lang = product ? (str(product.ingredients_lc) || str(product.lc) || str(product.lang)).toLowerCase() : "";
  // The rules only read English. A list in another language would come back with no flags and look checked.
  const foreign = !english && !!main && !!lang && lang !== "en" && !looksEnglish(main);
  const ingredients = foreign ? "" : english || main;
  const url = OFF_PAGE + code;
  if (!product || typeof product !== "object" || (!name && !brand && !english && !main)) {
    return { status: "not_found", code, name: "", brand: "", ingredients: "", url };
  }
  const categories = Array.isArray(product.categories_tags) ? product.categories_tags : [];
  const labels = Array.isArray(product.labels_tags) ? product.labels_tags : [];
  const tagged = tagHits([...categories, ...labels]);
  return {
    status: foreign ? "other_language" : ingredients ? "found" : "no_ingredients",
    code,
    name,
    brand,
    ingredients,
    url,
    ...(tagged.length ? { tagged } : {}),
  };
}

/**
 * Look a barcode up in Open Food Facts. Resolves with not_found when no candidate code exists there.
 * Throws Error("unreachable") when the service fails, so an outage is never mistaken for a missing product.
 */
export async function fetchProduct(code: string, fetchImpl: typeof fetch = fetch): Promise<ProductInfo> {
  for (const candidate of candidateCodes(code)) {
    let res: Response;
    try {
      res = await fetchImpl(`${OFF_API}${candidate}?fields=${OFF_FIELDS}`, {
        headers: { "User-Agent": OFF_USER_AGENT, Accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      throw new Error("unreachable");
    }
    if (res.status === 404) continue;
    if (!res.ok) throw new Error("unreachable");
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      throw new Error("unreachable");
    }
    const info = parseOffProduct(candidate, body);
    if (info.status !== "not_found") return info;
  }
  return parseOffProduct(code, null);
}
