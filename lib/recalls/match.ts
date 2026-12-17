/* Deciding whether a recall record could be about the product in hand. Text matching only: recall feeds aren't keyed by barcode. */
import { foldWords, stemWord } from "@/lib/words";

export type SourceName = "FDA" | "USDA";

export interface RecallHit {
  source: SourceName;
  title: string;
  reason: string;
  date: string;
  classification: string;
  number: string;
  url: string;
  /** Lot codes, dates and package lines as the agency printed them, to compare with the package in hand. */
  codes: string;
}

export type SourceResult =
  /** `hits` are the closest few; `total` is how many records matched in all. */
  | { source: SourceName; status: "ok"; hits: RecallHit[]; total: number }
  | { source: SourceName; status: "error" };

export interface ProductRef {
  brand: string;
  name: string;
}

/** Words that say nothing about which product this is: marketing, sizes, colors and how the food was prepared. */
const STOP = new Set([
  "the", "and", "with", "for", "from", "original", "classic", "organic", "natural", "fresh", "new", "premium",
  "style", "flavor", "flavored", "flavour", "brand", "family", "size", "pack", "count", "large", "small", "medium",
  "mini", "net", "per", "each", "inc", "llc", "company",
  "frozen", "cooked", "uncooked", "raw", "whole", "sliced", "diced", "chopped", "shredded", "ground", "dried", "canned",
  "roasted", "baked", "smoked", "grilled", "fried", "boneless", "skinless", "salted", "unsalted", "sweet", "spicy",
  "hot", "mild", "lite", "light", "low", "free", "fat", "reduced", "extra", "ready", "eat",
  "red", "green", "white", "black", "yellow", "blue", "brown", "golden",
]);

/** Lowercased words of three letters or more, minus sizes, numbers and words that don't tell products apart. */
export function distinctiveWords(s: string): string[] {
  return [...new Set(foldWords(s).filter((w) => w.length >= 3 && !/^\d/.test(w) && !STOP.has(w)))];
}

/** A brand may be a number ("365"), so digits count here. */
function brandWords(brand: string): string[] {
  return [...new Set(foldWords(brand).filter((w) => (w.length >= 3 || /\d/.test(w)) && !STOP.has(w)))].map(stemWord);
}

function productWords(product: ProductRef): { brand: string[]; name: string[] } {
  const brand = brandWords(product.brand);
  const name = distinctiveWords(product.name)
    .map(stemWord)
    .filter((w) => !brand.includes(w));
  return { brand, name: [...new Set(name)] };
}

/**
 * False when no recall text could ever match: no usable brand word and fewer than two product words.
 * The screen then asks for a fuller name, since "no match" would claim a check that never happened.
 */
export function canMatch(product: ProductRef): boolean {
  const { brand, name } = productWords(product);
  return brand.length > 0 || name.length >= 2;
}

/**
 * 0 when the record can't be about this product. Otherwise 1 plus the number of product words it names,
 * so the record that names the flavor ranks above its siblings.
 * With a brand: every brand word appears, plus one other product word when the product has any.
 * Without a brand: two product words appear.
 */
export function matchScore(product: ProductRef, recallText: string): number {
  const have = new Set(foldWords(recallText).map(stemWord));
  const { brand, name } = productWords(product);
  const named = name.filter((w) => have.has(w)).length;
  if (brand.length) {
    if (!brand.every((w) => have.has(w))) return 0;
    return name.length === 0 || named > 0 ? 1 + named : 0;
  }
  return named >= 2 ? 1 + named : 0;
}

export function isPossibleMatch(product: ProductRef, recallText: string): boolean {
  return matchScore(product, recallText) > 0;
}

/** The closest matches first, then the newest. `total` counts every match, shown or not. */
export function rankHits(scored: { hit: RecallHit; score: number }[], limit = 3): { hits: RecallHit[]; total: number } {
  const hits = [...scored]
    .sort((a, b) => b.score - a.score || b.hit.date.localeCompare(a.hit.date))
    .slice(0, limit)
    .map((s) => s.hit);
  return { hits, total: scored.length };
}
