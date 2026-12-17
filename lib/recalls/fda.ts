/* FDA recalls through the openFDA food enforcement endpoint. */
import { cleanText } from "@/lib/text";
import { distinctiveWords, isPossibleMatch, topHits, type ProductRef, type RecallHit } from "./match";

const FDA_API = "https://api.fda.gov/food/enforcement.json";
export const FDA_RECALLS_PAGE = "https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts";

function phrase(s: string): string {
  return String(s || "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/["\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildFdaUrl(product: ProductRef, apiKey?: string): string {
  const brand = phrase(product.brand);
  const terms = brand
    ? [`product_description:"${brand}"`]
    : distinctiveWords(product.name)
        .slice(0, 2)
        .map((w) => `product_description:"${w}"`);
  const search = ['status:"Ongoing"', ...terms].join(" AND ");
  return (
    `${FDA_API}?search=${encodeURIComponent(search)}&limit=50&sort=${encodeURIComponent("report_date:desc")}` +
    (apiKey ? `&api_key=${encodeURIComponent(apiKey)}` : "")
  );
}

function isoDate(v: unknown): string {
  const s = typeof v === "string" ? v : "";
  return /^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}` : s;
}

/** Throws on a body that isn't an openFDA result, so an unexpected answer is never read as "no recalls". */
export function parseFda(json: unknown, product: ProductRef): RecallHit[] {
  const body = json as { results?: unknown; error?: { code?: unknown } } | null;
  if (body && typeof body === "object" && body.error && body.error.code === "NOT_FOUND") return [];
  if (!body || typeof body !== "object" || !Array.isArray(body.results)) throw new Error("unexpected FDA response");
  const hits: RecallHit[] = [];
  for (const r of body.results as Record<string, unknown>[]) {
    if (!r || String(r.status || "").toLowerCase() !== "ongoing") continue;
    const description = cleanText(r.product_description);
    if (!isPossibleMatch(product, description + " " + cleanText(r.recalling_firm))) continue;
    hits.push({
      source: "FDA",
      title: description.length > 220 ? description.slice(0, 217) + "..." : description,
      reason: cleanText(r.reason_for_recall),
      date: isoDate(r.recall_initiation_date) || isoDate(r.report_date),
      classification: cleanText(r.classification),
      number: cleanText(r.recall_number),
      url: FDA_RECALLS_PAGE,
    });
  }
  return topHits(hits);
}
