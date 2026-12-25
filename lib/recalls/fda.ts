/*
 * FDA recalls through the openFDA food enforcement endpoint.
 * The whole list of ongoing food recalls is read (about a thousand records) and matched here.
 * A narrower query could miss a record the matcher would accept, and that miss would read as "no match".
 */
import { cleanText } from "@/lib/text";
import { isNear, matchScore, rankHits, recallWords, type ProductRef, type RecallHit } from "./match";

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
    .map((r) => ({
      description: cleanText(r.product_description).slice(0, 2000),
      firm: cleanText(r.recalling_firm),
      reason: cut(cleanText(r.reason_for_recall), 300),
      codes: cut(cleanText(r.code_info), 400),
      date: isoDate(r.recall_initiation_date) || isoDate(r.report_date),
      classification: cleanText(r.classification),
      number: cleanText(r.recall_number),
    }));
  return { total, records };
}

/** A record's words, worked out the first time it is matched. A saved list of sixty products reads each record once, not sixty times. */
const WORDS = new WeakMap<FdaRecord, Set<string>>();
function wordsOf(r: FdaRecord): Set<string> {
  let have = WORDS.get(r);
  if (!have) WORDS.set(r, (have = recallWords(r.description + " " + r.firm)));
  return have;
}

/** Records that could be about this product. The brand may appear in the product text or in the firm's name. */
export function matchFda(records: FdaRecord[], product: ProductRef, now: number = Date.now()): { hits: RecallHit[]; total: number } {
  const scored: { hit: RecallHit; score: number }[] = [];
  for (const r of records) {
    const text = wordsOf(r);
    const score = matchScore(product, text);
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
        near: isNear(product, text, r.date, now),
      },
    });
  }
  return rankHits(scored);
}
