/*
 * The ingredient list on a recipe page. Most recipe sites publish it a second time in a standard form, schema.org's
 * Recipe, so that search engines can show it. That form is read here and nothing else on the page is.
 * It imports nothing and trusts nothing: a page is whatever its site chose to send.
 */

export interface PageRecipe {
  name: string;
  ingredients: string[];
  /** How many other recipes with a list of their own are on the page. Only this one was read. */
  others: number;
  /** True when some or all of it came from the list shown on the page, which isn't in a standard form. */
  shown?: true;
  /** True when the list was longer than is kept, so its end is missing. */
  cut?: true;
}

/** What one recipe may hold. Real ones are far under all three. Anything past them is reported as cut. */
const MAX_LINES = 150;
const MAX_LINE = 2000;
const MAX_NAME = 160;
/** How far into a page's data to look for the recipe, and how many things in it to look at. */
const MAX_DEPTH = 12;
const MAX_NODES = 20_000;

const NAMED: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ensp: " ", emsp: " ", thinsp: " ",
  frac12: "½", frac14: "¼", frac34: "¾", frac13: "⅓", frac23: "⅔", frac18: "⅛", frac38: "⅜", frac58: "⅝", frac78: "⅞", frasl: "/",
  deg: "°", ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", hellip: "…", bull: "•", times: "×", reg: "®", trade: "™",
};
const ACCENT: Record<string, string> = { grave: "\u0300", acute: "\u0301", circ: "\u0302", tilde: "\u0303", uml: "\u0308", ring: "\u030a", cedil: "\u0327" };

function entity(whole: string, body: string): string {
  if (body[0] === "#") {
    const code = /^#x/i.test(body) ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
    return code > 31 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : " ";
  }
  if (NAMED[body]) return NAMED[body];
  const letter = body.match(/^([A-Za-z])(grave|acute|circ|tilde|uml|ring|cedil)$/);
  return letter ? (letter[1] + ACCENT[letter[2]]).normalize("NFC") : whole;
}
const decode = (s: string) => s.replace(/&(#\d{1,7}|#x[0-9a-f]{1,6}|[a-z][a-z0-9]{1,9});/gi, entity);

/** Text as a person would read it: no tags, no entities (some sites write them twice over), single spaces. */
function plainText(v: unknown, max: number): string {
  if (typeof v !== "string" && typeof v !== "number") return "";
  const once = decode(String(v).slice(0, max * 8));
  return decode(once.replace(/<[^<>]{0,2000}>/g, " "))
    .replace(/<[^<>]{0,2000}>/g, " ")
    .replace(/[\s\u00a0\u200b\ufeff]+/g, " ")
    .trim()
    .slice(0, max);
}

/** Where one line of a list ends when the whole list is one piece of HTML. */
const BREAK = /\n|<br\s*\/?>|<\/?(?:li|p|div|tr|h[1-6]|ul|ol|dd|dt)\b[^<>]{0,1000}>/i;
const split = (html: string): string[] =>
  html
    .slice(0, 200_000)
    .split(BREAK)
    .map((p) => plainText(p, MAX_LINE))
    .filter((p) => /[\p{L}\d]/u.test(p));

/** An ingredient list as an array of lines, whichever way the site wrote it. */
function lines(v: unknown, depth = 0): string[] {
  if (depth > 4) return [];
  // A list with one entry is usually the whole list written as one string.
  if (Array.isArray(v)) return v.length === 1 ? lines(v[0], depth) : v.slice(0, MAX_LINES * 2).flatMap((x) => lines(x, depth + 1));
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return o.itemListElement !== undefined ? lines(o.itemListElement, depth + 1) : lines(o.name ?? o.text ?? o.item, depth + 1);
  }
  if (typeof v !== "string") return [];
  // Among others each string is one line. On its own it is the whole list, broken by lines or tags.
  return depth === 0 ? split(decode(v)) : [plainText(v, MAX_LINE)].filter(Boolean);
}

/** JSON as sites write it: wrapped in a comment, with raw line breaks inside strings, or with a stray comma or semicolon. */
function tolerant(text: string): unknown {
  const body = text
    .trim()
    .replace(/^(?:\/\/|\/\*)?\s*<!(?:--|\[CDATA\[)(?:\s*\*\/)?/, "")
    .replace(/(?:\/\/|\/\*)?\s*(?:-->|\]\]>)(?:\s*\*\/)?$/, "")
    .trim()
    .replace(/;$/, "");
  try {
    return JSON.parse(body);
  } catch {
    const tidy = body.replace(/[\u0000-\u001f]+/g, " ").replace(/,\s*([\]}])/g, "$1");
    try {
      return JSON.parse(tidy);
    } catch {
      return undefined;
    }
  }
}

const isRecipe = (t: unknown): boolean => (Array.isArray(t) ? t.some(isRecipe) : typeof t === "string" && /(?:^|[/:#])Recipe$/i.test(t.trim()));

/** Every recipe in the page's data, in the order the page gives them. */
function recipesIn(root: unknown): Record<string, unknown>[] {
  const found: Record<string, unknown>[] = [];
  let seen = 0;
  const walk = (v: unknown, depth: number) => {
    if (!v || typeof v !== "object" || depth > MAX_DEPTH || ++seen > MAX_NODES) return;
    if (!Array.isArray(v) && isRecipe((v as Record<string, unknown>)["@type"])) found.push(v as Record<string, unknown>);
    for (const x of Object.values(v)) walk(x, depth + 1);
  };
  walk(root, 0);
  return found;
}

/** The text of each data block in the page. Found by position, so an unclosed one can't make a search run away. */
function dataBlocks(html: string): string[] {
  const out: string[] = [];
  const open = /<script\b([^>]{0,1000})>/gi;
  for (let m = open.exec(html); m && out.length < 60; m = open.exec(html)) {
    if (!/type\s*=\s*["']?application\/ld\+json/i.test(m[1])) continue;
    const from = open.lastIndex;
    const close = html.slice(from).search(/<\/script/i);
    if (close < 0) break;
    out.push(html.slice(from, from + close));
    open.lastIndex = from + close;
  }
  return out;
}

const attribute = (tag: string, name: string): string => {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i"));
  return m ? (m[1] ?? m[2] ?? m[3] ?? "") : "";
};

/** What is inside an element, given where its opening tag ends. Follows elements of the same kind nested in it. */
function inside(html: string, tag: string, from: number): string {
  const near = html.slice(from, from + 120_000);
  const re = new RegExp(`<(/?)${tag}\\b`, "gi");
  let open = 1;
  let steps = 0;
  for (let m = re.exec(near); m && ++steps < 4000; m = re.exec(near)) {
    open += m[1] ? -1 : 1;
    if (!open) return near.slice(0, m.index);
  }
  return "";
}

/** The other standard form: the same names written as attributes on the page's own elements. */
function markedUp(html: string): string[] {
  const tags = /<([a-z][a-z0-9]*)\b([^<>]{0,1000}\bitemprop\s*=[^<>]{0,4000})>/gi;
  const out: string[] = [];
  let looked = 0;
  for (let m = tags.exec(html); m && ++looked < 3000 && out.length <= MAX_LINES; m = tags.exec(html)) {
    const props = attribute(m[2], "itemprop").toLowerCase().split(/\s+/);
    if (!props.includes("recipeingredient") && !props.includes("ingredients")) continue;
    const content = attribute(m[2], "content");
    const body = content ? decode(content) : m[1].toLowerCase() === "meta" ? "" : inside(html, m[1], tags.lastIndex);
    // One element for each ingredient holds one line. One element for all of them holds blocks or breaks.
    const many = /<(?:br|li|p|div)\b[\s\S]*<(?:br|li|p|div)\b/i.test(body);
    out.push(...(many ? split(body) : [plainText(body, MAX_LINE)].filter(Boolean)));
    if (body && !content) tags.lastIndex += body.length;
  }
  return out;
}

/** A line that opens with an amount, as an ingredient does and a menu link or a paragraph doesn't. */
const AMOUNT = /^(?!\S{1,6}[- ](?:minutes?|mins?|hours?|days?|ingredients?|steps?|best|easy|servings?)(?![a-z]))(?:about |approx\.? |~ ?)?(?:\d|[¼½¾⅐-⅞]|(?:an?|one|two|three|four|half|a few|pinch|dash|handful|small|large|medium)\b)/i;

/** Every list on the page inside something the page calls ingredients. Each is one box, as its lines. */
function boxes(html: string): string[][] {
  const tags = /<(div|section|ul|ol|table|article|aside)\b([^<>]{0,1000}(?:class|id|data-testid)\s*=\s*["'][^"'<>]{0,400}ingredient[^<>]{0,1000})>/gi;
  const out: string[][] = [];
  let looked = 0;
  for (let m = tags.exec(html); m && ++looked < 60; m = tags.exec(html)) {
    const items = inside(html, m[1], tags.lastIndex)
      .split(/<li\b[^<>]{0,1000}>/i)
      .slice(1)
      .map((x) => plainText(x.split(/<\/li\b|<ul\b|<ol\b/i)[0], MAX_LINE))
      .filter((x) => /\p{L}/u.test(x));
    if (items.length > 1) out.push([...new Set(items)]);
  }
  return out;
}

/** The box that is plainly an ingredient list, for a page that publishes none: most of its lines open with an amount. */
function shownList(html: string): string[] {
  const best = { list: [] as string[], amounts: 1 };
  for (const list of boxes(html)) {
    const amounts = list.filter((l) => AMOUNT.test(l)).length;
    if (amounts > best.amounts && amounts >= list.length / 2) Object.assign(best, { list, amounts });
  }
  return best.list;
}

/** What the page's own list has that the published one doesn't. Only the box that holds the published list is looked at. */
function leftOut(html: string, published: string[]): string[] {
  for (const list of boxes(html)) {
    if (missingFrom(list, published).length <= published.length / 4) {
      const extra = missingFrom(published, list).filter((l) => AMOUNT.test(l));
      // A box with much more in it than the list is a whole article, and its lines aren't ingredients.
      if (list.length <= published.length * 3 + 5) return extra;
    }
  }
  return [];
}

/** The words of a line that say what food it is. */
const foodWords = (line: string) =>
  line
    .toLowerCase()
    .normalize("NFD")
    .split(/[^a-z]+/)
    .filter((w) => w.length > 2 && !/^(?:cups?|tbsp|tbsps|tsp|tsps|tablespoons?|teaspoons?|ounces?|pounds?|grams?|the|and|for|plus|with|about|into|optional)$/.test(w));

/** The lines of `more` whose foods `list` doesn't already have. */
function missingFrom(list: string[], more: string[]): string[] {
  const have = new Set(list.flatMap(foodWords));
  return more.filter((line) => {
    const words = foodWords(line);
    return words.length > 0 && words.filter((w) => have.has(w)).length < words.length / 2;
  });
}

/** The list out of a block that wouldn't parse: the array on its own is often fine when something before it isn't. */
function salvage(block: string): { name: string; list: unknown } | null {
  const at = block.search(/"recipeIngredients?"\s*:\s*\[/i);
  if (at < 0 || !/"@type"\s*:[^{}]{0,200}Recipe"/i.test(block)) return null;
  const from = block.indexOf("[", at);
  const strings = /"((?:[^"\\]|\\.)*)"|(\])/g;
  strings.lastIndex = from;
  const list: string[] = [];
  const read = (s: string) => {
    const v = tolerant(`"${s}"`);
    return typeof v === "string" ? v : s;
  };
  for (let m = strings.exec(block); m && !m[2] && list.length <= MAX_LINES; m = strings.exec(block)) list.push(read(m[1]));
  const name = block.match(/"name"\s*:\s*"((?:[^"\\]|\\.){0,400})"/);
  return list.length ? { name: name ? read(name[1]) : "", list } : null;
}

/** What the page calls itself, for a list that came without a name. The dish's name raises things its list may not. */
function pageTitle(html: string): string {
  const h1 = /<h1\b[^<>]{0,1000}>/i.exec(html);
  const heading = h1 ? plainText(inside(html, "h1", h1.index + h1[0].length), MAX_NAME) : "";
  if (heading) return heading;
  const og = html.match(/<meta\b[^<>]{0,300}property\s*=\s*["']og:title["'][^<>]{0,600}>/i);
  const title = html.match(/<title\b[^<>]{0,300}>([^<]{1,400})</i);
  return plainText(og ? attribute(og[0], "content") : title ? title[1] : "", MAX_NAME);
}

/** The recipe on a page, or null when it doesn't publish one with a list. Null is never the same as an empty list. */
export function readRecipe(html: string): PageRecipe | null {
  const all: { name: string; list: string[] }[] = [];
  const add = (name: unknown, value: unknown) => {
    const list = lines(value);
    if (list.length && !all.some((a) => a.list.join("\n") === list.join("\n"))) all.push({ name: plainText(name, MAX_NAME), list });
  };
  for (const block of dataBlocks(html)) {
    const data = tolerant(block);
    if (data === undefined) {
      const part = salvage(block);
      if (part) add(part.name, part.list);
      continue;
    }
    for (const r of recipesIn(data)) add(Array.isArray(r.name) ? r.name[0] : (r.name ?? r.headline), r.recipeIngredient ?? r.ingredients ?? r.recipeIngredients);
  }
  const found = all[0] ?? { name: "", list: markedUp(html) };
  // One site publishes "Chicken" as the whole list. One short line isn't a recipe, and must not look like one that was checked.
  const published = found.list.length === 1 && foodWords(found.list[0]).length < 5 ? { ...found, list: [] } : found;
  // Some sites publish part of their own list, such as the cake and not its icing.
  const extra = published.list.length ? leftOut(html, published.list) : shownList(html);
  const list = [...published.list, ...extra];
  if (!list.length) return null;
  return {
    name: published.name || pageTitle(html),
    ingredients: list.slice(0, MAX_LINES),
    others: Math.max(0, all.length - 1),
    ...(extra.length ? { shown: true as const } : {}),
    ...(list.length > MAX_LINES ? { cut: true as const } : {}),
  };
}

/** Words that turn up in the lines of an English recipe and not in one written in another language. */
const ENGLISH =
  /(?<![a-z])(?:oz|lbs?|tbsp|tsp|bag|cups?|teaspoons?|tablespoons?|ounces?|pounds?|cloves?|heads?|slices?|pinch|handful|bunch|chopped|minced|sliced|diced|grated|peeled|melted|softened|beaten|crushed|shredded|divided|drained|rinsed|toasted|roasted|cooked|fresh|ground|dried|large|small|medium|and|or|with|for|to|taste|the|of|into|each|water|salt|pepper|sugar|brown|white|flour|oil|olive|milk|butter|cream|cheese|eggs?|garlic|onions?|chicken|beef|lemon|juice|rice|baking|powder|seeds?|leaves|sauce|stock|broth)(?![a-z])/g;

/** Whether a recipe's list is in English, the only language the rules read. A list in another one would look checked and not be. */
export function englishList(ingredients: string[]): boolean {
  const text = ingredients.join("\n").toLowerCase();
  const different = new Set(text.match(ENGLISH) || []).size;
  return different >= Math.min(4, Math.max(2, Math.ceil(ingredients.length / 4)));
}
