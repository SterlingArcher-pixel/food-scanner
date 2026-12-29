/*
 * USDA FoodData Central, branded foods: a second place to find a product's ingredient list by barcode.
 * Manufacturers supply these listings, and they can be years old, so the date is always carried along.
 */
import { expandShortUpc } from "@/lib/barcode";
import { reason, requestHeaders } from "@/lib/fetching";
import type { ProductInfo } from "@/lib/product";
import { cleanText } from "@/lib/text";

export const FDC_API = "https://api.nal.usda.gov/fdc/v1/foods/search";
export const FDC_PAGE = "https://fdc.nal.usda.gov/food-details/";
/** USDA's public key for trying the service. It allows only a few lookups an hour from one address. */
export const FDC_DEMO_KEY = "DEMO_KEY";

const strip0 = (s: unknown) => String(s ?? "").replace(/\D/g, "").replace(/^0+/, "");

/** USDA files US barcodes in their 12-digit form, short ones included. */
export function fdcSearchUrl(code: string): string {
  const full = expandShortUpc(code);
  const query = full ?? (code.length === 8 ? code : strip0(code).padStart(12, "0"));
  return `${FDC_API}?query=${query}&dataType=Branded&pageSize=10`;
}

export interface FdcProduct {
  name: string;
  brand: string;
  ingredients: string;
  /** The date USDA published this listing, YYYY-MM-DD, or "" when it gives none. */
  listed: string;
  url: string;
}

/**
 * The newest branded listing with exactly this barcode and an ingredient list, or null when there is none.
 * Throws on a body that isn't a search result, so a refusal is never read as "USDA has nothing".
 */
export function parseFdc(code: string, json: unknown): FdcProduct | null {
  const foods = json && typeof json === "object" ? (json as { foods?: unknown }).foods : undefined;
  if (!Array.isArray(foods)) throw new Error("unexpected USDA response");
  const want = strip0(expandShortUpc(code) ?? code);
  const same = (foods as Record<string, unknown>[])
    .filter((f) => f && typeof f === "object" && strip0(f.gtinUpc) === want && cleanText(f.ingredients))
    .sort((a, b) => String(b.publishedDate ?? "").localeCompare(String(a.publishedDate ?? "")));
  const f = same[0];
  if (!f) return null;
  const listed = String(f.publishedDate ?? "");
  return {
    name: cleanText(f.description),
    brand: cleanText(f.brandName) || cleanText(f.brandOwner),
    ingredients: cleanText(f.ingredients),
    listed: /^\d{4}-\d{2}-\d{2}/.test(listed) ? listed.slice(0, 10) : "",
    url: FDC_PAGE + encodeURIComponent(String(f.fdcId ?? "")) + "/nutrients",
  };
}

/** How often USDA is asked one question, and the pause before asking again. */
const TRIES = 3;
const PAUSE_MS = 300;
/** A refusal worth another try: USDA turns away good searches with a 400 page now and then. Never a rate limit or a bad key. */
const passing = (status: number) => status === 400 || status >= 500;

/**
 * One question to USDA, answered with the JSON it sent. A passing refusal is asked again twice. The public demo key goes in the address, as USDA documents it.
 * A private key goes in a header, so it never appears in an address or a log.
 */
export async function askFdc(address: string, opts: { apiKey: string; fetchImpl?: typeof fetch }): Promise<unknown> {
  const demo = opts.apiKey === FDC_DEMO_KEY;
  const url = address + (demo ? `&api_key=${FDC_DEMO_KEY}` : "");
  const headers = { ...requestHeaders("application/json"), ...(demo ? {} : { "X-Api-Key": opts.apiKey }) };
  let res: Response;
  let text: string;
  for (let tried = 1; ; tried++) {
    try {
      res = await (opts.fetchImpl ?? fetch)(url, { headers, signal: AbortSignal.timeout(8000) });
      text = await res.text();
    } catch (e) {
      throw new Error("unreachable: " + reason(e));
    }
    if (res.ok || tried >= TRIES || !passing(res.status)) break;
    await new Promise((done) => setTimeout(done, PAUSE_MS));
  }
  if (!res.ok) throw new Error(`unreachable: HTTP ${res.status} ${text.slice(0, 100).replace(/\s+/g, " ")}`);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("unreadable: " + text.slice(0, 100).replace(/\s+/g, " "));
  }
}

/** Ask USDA for this barcode. */
export async function fetchFdc(code: string, opts: { apiKey: string; fetchImpl?: typeof fetch }): Promise<FdcProduct | null> {
  return parseFdc(code, await askFdc(fdcSearchUrl(code), opts));
}

/** Fill in USDA's ingredient list. The name and brand already found are kept; USDA's are used only when there were none. */
export function withUsda(off: ProductInfo, fdc: FdcProduct | null): ProductInfo {
  if (!fdc) return off;
  return {
    status: "found",
    code: off.code,
    name: off.name || fdc.name,
    brand: off.brand || fdc.brand,
    ingredients: fdc.ingredients,
    url: fdc.url,
    source: "usda",
    listed: fdc.listed,
    ...(off.tagged ? { tagged: off.tagged } : {}),
  };
}
