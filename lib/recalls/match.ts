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
  /** False when the record only shares the brand or an everyday food word, or is more than five years old. Shown, but not as a warning. */
  near: boolean;
  /** USDA gave the product list only as a PDF, so the products it covers can't be read here. */
  unlisted?: true;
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
  "can", "cans", "bottle", "bottles", "box", "bag", "jar", "carton", "tub", "pouch",
]);

/**
 * Everyday food words. Sharing one of these and a brand doesn't make two products the same: Kraft macaroni and cheese
 * isn't the bagel sandwich that lists Kraft cheese. Stems, as stemWord gives them.
 */
const EVERYDAY = new Set([
  "cheese", "chicken", "beef", "pork", "turkey", "fish", "egg", "milk", "cream", "butter", "yogurt", "bread", "rice", "pasta",
  "sauce", "soup", "salad", "snack", "chip", "cooky", "cracker", "candy", "chocolate", "bar", "cereal", "drink", "beverage",
  "juice", "water", "soda", "tea", "coffee", "fruit", "vegetable", "bean", "nut", "potato", "corn", "wheat", "oil", "sugar",
  "salt", "spice", "seasoning", "mix", "dinner", "meal", "bowl", "food", "product", "supplement", "vitamin", "capsule", "tablet",
  "powder", "vanilla", "topping", "dip", "dressing", "meat", "breast", "piece", "bite",
]);

/** How long a recall can still concern a package in someone's kitchen. Cans and dried goods are kept for years. */
const STILL_AROUND_MS = 5 * 365.25 * 24 * 60 * 60 * 1000;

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

/**
 * True when a record that matched looks like this product and not just this brand: it names a word that is the product's
 * own, or every word the product has. A record more than five years old is never close. One with no readable date can be.
 */
export function isNear(product: ProductRef, recallText: string, date: string, now: number): boolean {
  const started = Date.parse(date);
  if (Number.isFinite(started) && now - started > STILL_AROUND_MS) return false;
  const have = new Set(foldWords(recallText).map(stemWord));
  const { name } = productWords(product);
  if (!name.length) return false;
  return name.every((w) => have.has(w)) || name.some((w) => have.has(w) && !EVERYDAY.has(w));
}

/** True when every brand word appears in this text. False when the product has no usable brand. */
export function namesBrand(product: ProductRef, text: string): boolean {
  const { brand } = productWords(product);
  const have = new Set(foldWords(text).map(stemWord));
  return brand.length > 0 && brand.every((w) => have.has(w));
}

export function isPossibleMatch(product: ProductRef, recallText: string): boolean {
  return matchScore(product, recallText) > 0;
}

/** Close matches first, then by how many words they share, then the newest. `total` counts every match, shown or not. */
export function rankHits(scored: { hit: RecallHit; score: number }[], limit = 3): { hits: RecallHit[]; total: number } {
  const hits = [...scored]
    .sort((a, b) => Number(b.hit.near) - Number(a.hit.near) || b.score - a.score || b.hit.date.localeCompare(a.hit.date))
    .slice(0, limit)
    .map((s) => s.hit);
  return { hits, total: scored.length };
}
