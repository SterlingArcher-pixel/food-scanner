/* USDA recalls and public health alerts through the FSIS recall API (meat, poultry and egg products). */
import { cleanText } from "@/lib/text";
import { foldWords, stemWord } from "@/lib/words";
import { codeKey, printedCodes } from "./codes";
import { isNear, matchScore, namesBrand, rankHits, recallWords, stillAround, type ProductRef, type RecallHit } from "./match";

/** Every recall and alert that isn't archived. Matching happens here, not in the query. */
export const FSIS_URL = "https://www.fsis.usda.gov/fsis/api/recall/v/1?field_archive_recall=0";
export const FSIS_RECALLS_PAGE = "https://www.fsis.usda.gov/recalls";

export type FsisRecord = Record<string, string>;

const KEEP = [
  "field_title", "field_product_items", "field_summary", "field_recall_reason", "field_recall_classification",
  "field_recall_number", "field_recall_date", "field_recall_type", "field_establishment", "field_recall_url",
];

/** USDA sends some fields as text and some as lists of lines. Either way, plain text comes out. */
function flat(v: unknown): string {
  if (!Array.isArray(v)) return cleanText(v);
  return v
    .map((x) => cleanText(x).replace(/^[\u2022\-*\s]+/, ""))
    .filter(Boolean)
    .join("; ");
}

const yes = (v: unknown) => ["true", "1"].includes(String(v ?? "").toLowerCase());

/**
 * The list holds a decade of old alerts and Spanish copies alongside what is open now.
 * Current means: not archived, in English, and either an open recall or an alert USDA still marks active.
 */
function isCurrent(r: Record<string, unknown>): boolean {
  if (yes(r.field_archive_recall)) return false;
  if (/spanish|^es$/i.test(String(r.langcode ?? ""))) return false;
  return yes(r.field_active_notice) || /active recall/i.test(String(r.field_recall_type ?? ""));
}

/** Keep the current records and only the fields the matcher needs, as plain text. Throws on a non-list body. */
export function trimFsis(json: unknown): FsisRecord[] {
  if (!Array.isArray(json)) throw new Error("unexpected USDA response");
  return json
    .filter((r): r is Record<string, unknown> => !!r && typeof r === "object" && isCurrent(r as Record<string, unknown>))
    .map((r) => {
      const out: FsisRecord = {};
      for (const k of KEEP) {
        const v = flat(r[k]);
        if (v) out[k] = k === "field_summary" ? v.slice(0, 600) : v.slice(0, 3000);
      }
      return out;
    });
}

/** USDA's own links arrive as http. Anything that isn't a page on its site becomes the general recalls page. */
function fsisLink(url: string): string {
  const m = (url || "").match(/^https?:\/\/www\.fsis\.usda\.gov(\/[^\s]*)$/i);
  return m ? "https://www.fsis.usda.gov" + m[1] : FSIS_RECALLS_PAGE;
}

/** The products are in a linked PDF, not in the record. A large recall can cover dozens, so none are named. */
const ONLY_IN_PDF = /\bpdf\b|full product list|view (?:the )?(?:full )?list/i;

/** What USDA regulates. A recall that names no products could cover any of these, under a brand it doesn't name. */
const MEAT = new Set(
  ["meat", "poultry", "chicken", "turkey", "beef", "pork", "ham", "bacon", "sausage", "frank", "frankfurter", "hotdog", "wiener", "bologna", "salami",
   "pepperoni", "prosciutto", "pastrami", "kielbasa", "bratwurst", "chorizo", "liverwurst", "mortadella", "sopressata", "jerky", "deli", "lunchmeat"].map(stemWord),
);
const isMeat = (product: ProductRef) => foldWords(product.name).some((w) => MEAT.has(stemWord(w))) || /hot dog/i.test(product.name);

/** A record's words, worked out the first time it is matched: all of its text, and its title and firm alone for the brand check. */
const WORDS = new WeakMap<FsisRecord, { all: Set<string>; firm: Set<string>; barcodes: string[] }>();
function wordsOf(r: FsisRecord): { all: Set<string>; firm: Set<string>; barcodes: string[] } {
  let have = WORDS.get(r);
  if (!have) {
    have = {
      all: recallWords([r.field_title, r.field_product_items, r.field_summary, r.field_establishment].join(" ")),
      firm: recallWords((r.field_title || "") + " " + (r.field_establishment || "")),
      barcodes: printedCodes((r.field_product_items || "") + " | " + (r.field_summary || "")),
    };
    WORDS.set(r, have);
  }
  return have;
}

/** Takes the trimmed list from trimFsis. */
export function parseFsis(list: FsisRecord[], product: ProductRef, now: number = Date.now()): { hits: RecallHit[]; total: number } {
  const scored: { hit: RecallHit; score: number }[] = [];
  const code = codeKey(product.code);
  for (const r of list) {
    const { all: text, firm, barcodes } = wordsOf(r);
    const printed = code !== "" && barcodes.includes(code);
    const items = r.field_product_items || "";
    const unlisted = !items || ONLY_IN_PDF.test(items);
    // With no product list to read, "no match" would be a guess. The firm's own brand is treated as a match, and any
    // other meat or poultry product is pointed to the notice.
    const ownBrand = unlisted && namesBrand(product, firm);
    const score = matchScore(product, text) || (ownBrand || printed ? 1 : unlisted && isMeat(product) ? 0.5 : 0);
    if (!score) continue;
    scored.push({
      score,
      hit: {
        source: "USDA",
        title: r.field_title || items.slice(0, 220),
        reason: r.field_recall_reason || "",
        date: /^\d{4}-\d{2}-\d{2}/.test(r.field_recall_date || "") ? r.field_recall_date.slice(0, 10) : r.field_recall_date || "",
        classification: r.field_recall_classification || "",
        number: r.field_recall_number || "",
        url: fsisLink(r.field_recall_url || ""),
        codes: items.length > 400 ? items.slice(0, 397).trimEnd() + "..." : items,
        near: ownBrand || (printed && stillAround(r.field_recall_date || "", now)) || isNear(product, text, r.field_recall_date || "", now),
        ...(printed ? { barcode: true as const } : {}),
        ...(unlisted ? { unlisted: true as const } : {}),
      },
    });
  }
  return rankHits(scored);
}
