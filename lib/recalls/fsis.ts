/* USDA recalls and public health alerts through the FSIS recall API (meat, poultry and egg products). */
import { cleanText } from "@/lib/text";
import { isPossibleMatch, topHits, type ProductRef, type RecallHit } from "./match";

/** Every recall and alert that isn't archived. Matching happens here, not in the query. */
export const FSIS_URL = "https://www.fsis.usda.gov/fsis/api/recall/v/1?field_archive_recall=0";
export const FSIS_RECALLS_PAGE = "https://www.fsis.usda.gov/recalls";

export type FsisRecord = Record<string, string>;

const KEEP = [
  "field_title", "field_product_items", "field_summary", "field_recall_reason", "field_recall_classification",
  "field_recall_number", "field_recall_date", "field_active_notice", "field_archive_recall", "field_recall_type",
  "field_establishment", "field_recall_url",
];

/** Keep only what the matcher needs, as plain text, so the list is small enough to cache. Throws on a non-list body. */
export function trimFsis(json: unknown): FsisRecord[] {
  if (!Array.isArray(json)) throw new Error("unexpected USDA response");
  return json
    .filter((r) => r && typeof r === "object")
    .map((r) => {
      const out: FsisRecord = {};
      for (const k of KEEP) {
        const v = cleanText((r as Record<string, unknown>)[k]);
        if (v) out[k] = k === "field_summary" ? v.slice(0, 600) : v;
      }
      return out;
    });
}

const yes = (v: unknown) => ["true", "1"].includes(String(v ?? "").toLowerCase());

export function parseFsis(json: unknown, product: ProductRef): RecallHit[] {
  const hits: RecallHit[] = [];
  for (const r of trimFsis(json)) {
    if (yes(r.field_archive_recall)) continue;
    if (!yes(r.field_active_notice) && !/active recall|public health alert/i.test(r.field_recall_type || "")) continue;
    const text = [r.field_title, r.field_product_items, r.field_summary, r.field_establishment].join(" ");
    if (!isPossibleMatch(product, text)) continue;
    const url = r.field_recall_url || "";
    hits.push({
      source: "USDA",
      title: r.field_title || r.field_product_items || "",
      reason: r.field_recall_reason || "",
      date: /^\d{4}-\d{2}-\d{2}/.test(r.field_recall_date || "") ? r.field_recall_date.slice(0, 10) : r.field_recall_date || "",
      classification: r.field_recall_classification || "",
      number: r.field_recall_number || "",
      url: url.startsWith("https://www.fsis.usda.gov/") ? url : FSIS_RECALLS_PAGE,
    });
  }
  return topHits(hits);
}
