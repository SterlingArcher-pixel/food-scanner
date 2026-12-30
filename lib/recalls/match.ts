/* Deciding whether a recall record could be about the product in hand: by the barcode when the record prints it, otherwise by its words. */
import { foldWords, stemWord } from "@/lib/words";
import { codeKey } from "./codes";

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
  /** The barcode that was scanned is printed in this record. The lot still decides. */
  barcode?: true;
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
  /** The barcode, when the product came from one. */
  code?: string;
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
  "blend", "wild", "caught", "pure", "market",
]);

/**
 * More words that half the foods in a kitchen share. They count for less only when there is no brand to go by:
 * "Roasted tomato pasta" isn't a roasted tomato hummus. With a brand, "Acme strawberry pouch" is worth a warning.
 */
const COMMON = new Set(
  ["ice", "plain", "regular", "type", "made", "added", "not", "without", "mixed", "assorted", "cut", "chunk", "slice", "stick",
   "cup", "kit", "tray", "platter", "sandwich", "wrap", "roll", "bun", "croissant", "crust", "dough", "flour", "grain", "gluten", "protein", "vegetarian", "vegan",
   "tomato", "onion", "garlic", "pepper", "lettuce", "carrot", "olive", "honey", "peanut", "caramel", "cinnamon", "coconut", "lemon", "lime", "apple", "banana",
   "berry", "strawberry", "cheddar", "mozzarella", "parmesan", "ham", "bacon", "sausage", "mexican", "italian", "greek", "american", "chinese", "japanese", "french",
  ].map(stemWord),
);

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

/** A product's words are worked out once and reused for every record it is compared with. Checked against the text, in case the object was changed. */
const PRODUCT_WORDS = new WeakMap<ProductRef, { b: string; n: string; words: { brand: string[]; name: string[] } }>();

function productWords(product: ProductRef): { brand: string[]; name: string[] } {
  const held = PRODUCT_WORDS.get(product);
  if (held && held.b === product.brand && held.n === product.name) return held.words;
  const brand = brandWords(product.brand);
  const name = distinctiveWords(product.name)
    .map(stemWord)
    .filter((w) => !brand.includes(w));
  const words = { brand, name: [...new Set(name)] };
  PRODUCT_WORDS.set(product, { b: product.brand, n: product.name, words });
  return words;
}

/**
 * A recall's text as the set of its words, folded and stemmed. A caller that compares one record with many products
 * builds this once and passes it in place of the text.
 */
export function recallWords(text: string): Set<string> {
  return new Set(foldWords(text).map(stemWord));
}

/** A recall's text, or its words already worked out by `recallWords`. */
export type RecallText = string | Set<string>;
const wordsOf = (recall: RecallText): Set<string> => (typeof recall === "string" ? recallWords(recall) : recall);

/**
 * False when no recall text could ever match: no usable brand word and fewer than two product words.
 * The screen then asks for a fuller name, since "no match" would claim a check that never happened.
 */
export function canMatch(product: ProductRef): boolean {
  const { brand, name } = productWords(product);
  return brand.length > 0 || name.length >= 2;
}

/** True when there is anything to look for: enough of a name, or a barcode. With a barcode alone, finding nothing settles nothing. */
export function canCheck(product: ProductRef): boolean {
  return canMatch(product) || codeKey(product.code) !== "";
}

/**
 * 0 when the record can't be about this product. Otherwise 1 plus the number of product words it names,
 * so the record that names the flavor ranks above its siblings.
 * With a brand: every brand word appears, plus one other product word when the product has any.
 * Without a brand: two product words appear.
 */
export function matchScore(product: ProductRef, recallText: RecallText): number {
  const have = wordsOf(recallText);
  const { brand, name } = productWords(product);
  const named = name.filter((w) => have.has(w)).length;
  if (brand.length) {
    if (!brand.every((w) => have.has(w))) return 0;
    return name.length === 0 || named > 0 ? 1 + named : 0;
  }
  return named >= 2 ? 1 + named : 0;
}

/** False for a record more than five years old. One with no readable date still counts. */
export function stillAround(date: string, now: number): boolean {
  const started = Date.parse(date);
  return !(Number.isFinite(started) && now - started > STILL_AROUND_MS);
}

/**
 * True when a record that matched looks like this product and not just this brand: it names a word that is the product's
 * own, or every word the product has. Without a brand to go by it takes two words of its own (29 December 2026).
 * A record more than five years old is never close.
 */
export function isNear(product: ProductRef, recallText: RecallText, date: string, now: number): boolean {
  if (!stillAround(date, now)) return false;
  const have = wordsOf(recallText);
  const { brand, name } = productWords(product);
  if (!name.length) return false;
  const own = name.filter((w) => have.has(w) && !EVERYDAY.has(w) && (brand.length > 0 || !COMMON.has(w)));
  return name.every((w) => have.has(w)) || own.length >= (brand.length ? 1 : 2);
}

/** True when every brand word appears in this text. False when the product has no usable brand. */
export function namesBrand(product: ProductRef, text: RecallText): boolean {
  const { brand } = productWords(product);
  const have = wordsOf(text);
  return brand.length > 0 && brand.every((w) => have.has(w));
}

export function isPossibleMatch(product: ProductRef, recallText: RecallText): boolean {
  return matchScore(product, recallText) > 0;
}

/** Close matches first, the scanned barcode ahead of the rest, then by how many words they share, then the newest. `total` counts every match, shown or not. */
export function rankHits(scored: { hit: RecallHit; score: number }[], limit = 3): { hits: RecallHit[]; total: number } {
  const hits = [...scored]
    .sort((a, b) => Number(b.hit.near) - Number(a.hit.near) || Number(!!b.hit.barcode) - Number(!!a.hit.barcode) || b.score - a.score || b.hit.date.localeCompare(a.hit.date))
    .slice(0, limit)
    .map((s) => s.hit);
  return { hits, total: scored.length };
}
