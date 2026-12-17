/* Deciding whether a recall record could be about the product in hand. Text matching only: recall feeds aren't keyed by barcode. */

export type SourceName = "FDA" | "USDA";

export interface RecallHit {
  source: SourceName;
  title: string;
  reason: string;
  date: string;
  classification: string;
  number: string;
  url: string;
}

export type SourceResult =
  | { source: SourceName; status: "ok"; hits: RecallHit[] }
  | { source: SourceName; status: "error" };

export interface ProductRef {
  brand: string;
  name: string;
}

/** Words that say nothing about which product this is. */
const STOP = new Set([
  "the", "and", "with", "for", "from", "original", "classic", "organic", "natural", "fresh", "new", "premium",
  "style", "flavor", "flavored", "flavour", "brand", "family", "size", "pack", "count", "large", "small", "medium",
  "mini", "net", "per", "each", "inc", "llc", "company",
]);

function words(s: string): string[] {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['\u2018\u2019`]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Lowercased words of three letters or more, minus sizes, numbers and marketing words. */
export function distinctiveWords(s: string): string[] {
  return [...new Set(words(s).filter((w) => w.length >= 3 && !/^\d/.test(w) && !STOP.has(w)))];
}

function stem(w: string): string {
  return w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w;
}

/**
 * With a brand: every brand word appears in the recall text, plus one other product word when the product has any.
 * Without a brand: two product words appear.
 */
export function isPossibleMatch(product: ProductRef, recallText: string): boolean {
  const have = new Set(words(recallText).map(stem));
  const brand = distinctiveWords(product.brand).map(stem);
  const nameWords = distinctiveWords(product.name)
    .map(stem)
    .filter((w) => !brand.includes(w));
  if (brand.length) {
    if (!brand.every((w) => have.has(w))) return false;
    return nameWords.length === 0 || nameWords.some((w) => have.has(w));
  }
  return nameWords.filter((w) => have.has(w)).length >= 2;
}

/** Newest first, at most three. */
export function topHits(hits: RecallHit[]): RecallHit[] {
  return [...hits].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
}
