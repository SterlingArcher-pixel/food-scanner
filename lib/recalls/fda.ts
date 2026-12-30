/*
 * FDA recalls through the openFDA food enforcement endpoint.
 * The whole list of ongoing food recalls is read (about a thousand records) and matched here.
 * A narrower query could miss a record the matcher would accept, and that miss would read as "no match".
 */
import { cleanText } from "@/lib/text";
import { codeKey, printedCodes } from "./codes";
import { isNear, matchScore, rankHits, recallWords, stillAround, type ProductRef, type RecallHit } from "./match";

const FDA_API = "https://api.fda.gov/food/enforcement.json";
export const FDA_RECALLS_PAGE = "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts";
/** openFDA's largest page. */
export const FDA_PAGE_SIZE = 1000;

export function fdaPageUrl(skip: number, apiKey?: string): string {
  return (
    `${FDA_API}?search=${encodeURIComponent('status:"Ongoing"')}&limit=${FDA_PAGE_SIZE}&skip=${skip}` +
    `&sort=${encodeURIComponent("report_date:desc")}` +
    (apiKey ? `&api_key=${encodeURIComponent(apiKey)}` : "")
  );
}

/** One recall record, cut down to what matching and display need. */
export interface FdaRecord {
  description: string;
  firm: string;
  reason: string;
  codes: string;
  date: string;
  classification: string;
  number: string;
  /** The barcodes the whole record prints, taken before its text is cut. */
  barcodes?: string[];
}

function isoDate(v: unknown): string {
  const s = typeof v === "string" ? v : "";
  return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s;
}

const cut = (s: string, max: number) => (s.length > max ? s.slice(0, max - 3).trimEnd() + "..." : s);

/**
 * Read one page of openFDA's answer. Throws on a body that isn't an openFDA result with a total,
 * so an unexpected answer is never read as "no recalls". openFDA answers NOT_FOUND for an empty page.
 */
export function trimFda(json: unknown): { total: number; records: FdaRecord[] } {
  const body = json as { results?: unknown; meta?: { results?: { total?: unknown } }; error?: { code?: unknown } } | null;
  if (body && typeof body === "object" && body.error && body.error.code === "NOT_FOUND") return { total: 0, records: [] };
  const total = body && typeof body === "object" ? body.meta?.results?.total : undefined;
  if (!body || !Array.isArray(body.results) || typeof total !== "number") throw new Error("unexpected FDA response");
  const records = (body.results as Record<string, unknown>[])
    .filter((r) => r && typeof r === "object")
    .map((r) => {
      const barcodes = printedCodes(cleanText(r.product_description) + " | " + cleanText(r.code_info));
      return {
        description: cleanText(r.product_description).slice(0, 2000),
        firm: cleanText(r.recalling_firm),
        reason: cut(cleanText(r.reason_for_recall), 300),
        codes: cut(cleanText(r.code_info), 400),
        date: isoDate(r.recall_initiation_date) || isoDate(r.report_date),
        classification: cleanText(r.classification),
        number: cleanText(r.recall_number),
        ...(barcodes.length ? { barcodes } : {}),
      };
    });
  return { total, records };
}

/** Where an ingredient list or an "in a kraft paper bag" ends and the notice goes back to naming products. */
const NEXT = String.raw`\b(?:net\s*w|nt\.?\s*wt|upc|gtin|sku|item\s*(?:no|num|#|\d)|distributed|manufactured|packed (?:by|for)|keep (?:refrig|frozen)|product of|serving)`;
const NOT_THE_PRODUCT = [
  new RegExp(String.raw`\bingredients?\b[\s\S]*?(?=${NEXT}|$)`, "gi"),
  new RegExp(String.raw`\b(?:contains?|made with|consisting of|topped with|smothered in|allergens?|may contain)\b[\s\S]*?(?=[.;|]|${NEXT}|$)`, "gi"),
  /\b(?:packaged|packed|sold|shipped|labell?ed) (?:in|into)\b[^.;|]*/gi,
  /\b(?:distributed|manufactured|produced|crafted|packed|made|sold)(?: (?:and|&) (?:distributed|manufactured|produced|sold))?(?: exclusively)? (?:by|for)\b[^.;|]*/gi,
];

/**
 * The part of a record that names what was recalled. The rest is ingredients, packaging and who sold it, and a word there
 * says nothing about the product: "Fresh Apple Juice" met a cider that "Contains 100% Juice", and a snack made with apples
 * and lemon juice (30 December 2026).
 */
export function productPart(description: string): string {
  return NOT_THE_PRODUCT.reduce((s, re) => s.replace(re, " | "), description);
}

/**
 * A record's words, worked out the first time it is matched: all of them, and those that name the product.
 * A saved list of sixty products reads each record once, not sixty times.
 */
const WORDS = new WeakMap<FdaRecord, { all: Set<string>; product: Set<string> }>();
function wordsOf(r: FdaRecord): { all: Set<string>; product: Set<string> } {
  let have = WORDS.get(r);
  if (!have) WORDS.set(r, (have = { all: recallWords(r.description + " " + r.firm), product: recallWords(productPart(r.description) + " " + r.firm) }));
  return have;
}

/** Records that could be about this product: the ones that print its barcode, and the ones that share its words. The brand may appear in the product text or in the firm's name. */
export function matchFda(records: FdaRecord[], product: ProductRef, now: number = Date.now()): { hits: RecallHit[]; total: number } {
  const scored: { hit: RecallHit; score: number }[] = [];
  const code = codeKey(product.code);
  for (const r of records) {
    const text = wordsOf(r);
    const printed = code !== "" && !!r.barcodes?.includes(code);
    const score = matchScore(product, text.all) || (printed ? 1 : 0);
    if (!score) continue;
    scored.push({
      score,
      hit: {
        source: "FDA",
        title: cut(r.description, 220),
        reason: r.reason,
        date: r.date,
        classification: r.classification,
        number: r.number,
        url: FDA_RECALLS_PAGE,
        codes: r.codes,
        near: printed ? stillAround(r.date, now) : isNear(product, text.product, r.date, now),
        ...(printed ? { barcode: true as const } : {}),
      },
    });
  }
  return rankHits(scored);
}
