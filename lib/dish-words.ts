/*
 * The words that name a dish, whatever order they come in: "Creamy tomato soup" and USDA's "Soup, cream of tomato" are
 * the same three. Used by the script that builds the recipe file and by the screen, so both read a name the same way.
 * It imports nothing, so the script can run it directly.
 */

/** Words that don't tell one dish from another. */
const SMALL = new Set(["a", "an", "and", "as", "at", "by", "for", "from", "in", "la", "nfs", "ns", "of", "on", "or", "our", "style", "the", "to", "with"]);
/** Different words for the same thing in a dish's name. */
const SAME: Record<string, string> = {
  creamy: "cream",
  creamed: "cream",
  vegetarian: "vegetable",
  veggie: "vegetable",
  veg: "vegetable",
  omelette: "omelet",
  barbecued: "barbecue",
  bbq: "barbecue",
  mac: "macaroni",
  hamburger: "burger",
  yoghurt: "yogurt",
};

/** One of a thing: tomatoes, berries, dishes, soups. */
export function single(w: string): string {
  if (w.length < 4 || /(?:ss|us|is)$/.test(w)) return w;
  if (/ies$/.test(w) && w.length > 5) return w.slice(0, -3) + "y";
  if (/(?:[^aeiou]o|sh|ch|x|ss)es$/.test(w)) return w.slice(0, -2);
  return /s$/.test(w) ? w.slice(0, -1) : w;
}

/** Lower case, no accents, straight apostrophes. */
export const plain = (s: string): string =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019]/g, "'");

export function dishWords(name: string): string[] {
  const words = plain(name)
    .replace(/'s(?![a-z])/g, "s")
    .replace(/(?<![a-z])con carne(?![a-z])/g, "meat")
    .replace(/(?<![a-z])frankfurters?(?: or hot dogs?)?(?![a-z])/g, "hot dog")
    .replace(/(?<![a-z])hotdogs?(?![a-z])/g, "hot dog")
    .replace(/(?<![a-z])meatloaf(?![a-z])/g, "meat loaf")
    .replace(/(?<![a-z])eggs? (?=omelet)|(?<=omelette? )eggs?(?![a-z])/g, "")
    .split(/[^a-z]+/)
    .filter((w) => w.length > 1 && !SMALL.has(w))
    .map(single);
  return [...new Set(words.map((w) => SAME[w] || w))];
}

/** Kinds of dish, not dishes. A name that is only one of these is too little to match on. */
const KINDS = new Set("bowl bread cake casserole cereal chicken cookie curry dessert dip dressing drink egg fish fruit gravy juice meat noodle pasta pie pizza pork potato rice roll salad sandwich sauce seafood soup stew taco tea turkey vegetable wrap beef".split(" "));

/** The key a dish is filed under: its words in alphabetical order. Empty when there is too little to go on. */
export function dishKey(name: string): string {
  const words = dishWords(name);
  if (!words.length || (words.length === 1 && (words[0].length < 3 || KINDS.has(words[0])))) return "";
  return [...words].sort().join(" ");
}
