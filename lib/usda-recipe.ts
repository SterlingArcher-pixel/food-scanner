/*
 * USDA's recipes for everyday dishes. For its national food survey USDA keeps an ingredient list for each dish people
 * say they ate ("Soup, cream of tomato"), and publishes them in FoodData Central, in the public domain. They say what a
 * dish is usually made with, never what is in the one on the table.
 */
import { askFdc, FDC_API, FDC_PAGE } from "@/lib/fdc";
import { norm } from "@/lib/rules/engine";
import type { UsualFood } from "@/lib/rules/types";

export interface UsdaRecipe {
  /** USDA's own name for the dish. */
  dish: string;
  url: string;
  foods: UsualFood[];
}

/** Words that don't tell one dish from another. */
const SMALL = new Set(["a", "an", "and", "as", "in", "nfs", "ns", "of", "on", "or", "the", "to", "with"]);
/** Different words for the same thing in a dish's name. */
const SAME: Record<string, string> = { creamy: "cream", creamed: "cream", vegetarian: "vegetable", veggie: "vegetable", veg: "vegetable" };

/** One of a thing: tomatoes, berries, dishes, soups. */
function single(w: string): string {
  if (w.length < 4 || /(?:ss|us|is)$/.test(w)) return w;
  if (/ies$/.test(w)) return w.slice(0, -3) + "y";
  if (/(?:[^aeiou]o|sh|ch|x|ss)es$/.test(w)) return w.slice(0, -2);
  return /s$/.test(w) ? w.slice(0, -1) : w;
}

/** The words that name a dish, each once, whatever order they came in. */
function dishWords(name: string): string[] {
  const words = norm(name).split(/[^a-z]+/).filter((w) => w.length > 1 && !SMALL.has(w)).map(single);
  return [...new Set(words.map((w) => SAME[w] || w))];
}

/** Fewer words than this name a kind of dish ("Soup"), not a dish. */
const MIN_WORDS = 2;

export function usdaRecipeUrl(name: string): string {
  return `${FDC_API}?query=${encodeURIComponent(dishWords(name).join(" "))}&dataType=Survey%20(FNDDS)&pageSize=15`;
}

/** Kinds of thing USDA puts first and qualifies after a comma: "Cheese, cheddar" is cheddar cheese. */
const KIND_LAST = new Set(["cheese", "oil", "vinegar", "bread", "rice", "sauce", "nuts", "beans", "squash", "peppers", "lettuce", "cabbage", "noodles", "mushrooms"]);
/** Second words that say how a food was stored, cut or prepared, not which food it is. */
const STATE =
  /(?:^|[^a-z])(?:raw|cooked|boiled|baked|roasted|fried|grilled|steamed|canned|frozen|fresh|dried|dry|powdered|as ingredient|nfs|ns|natural|commercial|regular|enriched|whole|plain|table|granulated|ready|prepared|drained|solids|unsalted|salted|with|without|all|salad|composite|home|tap|low|reduced|nonfat|part|separable|lean|and)(?:[^a-z]|$)|\d/;

/** One of USDA's ingredient names in plain words. More than one when it stands for a mix; none for water. */
export function tidyIngredient(usda: string): string[] {
  const parts = norm(usda).replace(/ as ingredient(?: in .*)?$/, "").split(",").map((p) => p.trim()).filter(Boolean);
  const [head = "", ...rest] = parts;
  const has = (re: RegExp) => rest.some((p) => re.test(p));
  const first = (re: RegExp) => rest.map((p) => p.match(re)?.[0]).find(Boolean);
  if (/^(?:beverages|water)$/.test(head)) return has(/^water$/) || head === "water" ? [] : rest[0] ? [rest[0]] : [];
  if (head === "snacks" && rest[0]) return [rest[0]];
  if (head === "vegetables") return ["vegetables"];
  if (head === "mirepoix") return ["onion", "carrot", "celery"];
  if (head === "tomato products") return ["tomato " + (first(/puree|paste|sauce/) || "product")];
  if (/^sugars?$/.test(head)) return [has(/brown/) ? "brown sugar" : has(/powdered/) ? "powdered sugar" : "sugar"];
  if (head === "salt") return ["salt"];
  if (head === "flour" || /^wheat flours?$/.test(head)) {
    const kind = first(/^(?:rice|corn|almond|oat|rye|buckwheat|potato|soy)$/);
    return [kind ? kind + " flour" : "flour"];
  }
  if (head === "cream") return [has(/heavy/) ? "heavy cream" : has(/sour/) ? "sour cream" : has(/half and half/) ? "half and half" : "cream"];
  if (head === "milk") return [has(/buttermilk/) ? "buttermilk" : has(/condensed/) ? "condensed milk" : has(/evaporated/) ? "evaporated milk" : "milk"];
  if (head === "egg" || head === "eggs") return [has(/^whites?$/) ? "egg white" : has(/^yolks?$/) ? "egg yolk" : "egg"];
  if (head === "spices") return rest[0] === "pepper" ? [(rest[1] ? rest[1] + " " : "") + "pepper"] : rest[0] ? [rest[0]] : [];
  if (head === "soup") {
    const base = first(/^(?:chicken|beef|vegetable|fish) (?:broth|stock)$/);
    const kind = has(/^stock$/) ? first(/^(?:chicken|beef|vegetable|fish)$/) : undefined;
    return [base || (kind ? kind + " stock" : rest[0] ? rest[0] + " soup" : "soup")];
  }
  if (head === "pork" && has(/bacon/)) return ["bacon"];
  if (head === "pork" && has(/^ham/)) return ["ham"];
  if (/^(?:beef|pork|lamb|turkey|chicken|veal|bison)$/.test(head)) return [has(/ground/) ? "ground " + head : head];
  const which = rest.find((p) => !STATE.test(p) && p.length <= 24);
  if (KIND_LAST.has(head) && which) return [which + " " + (head === "beans" || head === "nuts" || head === "noodles" ? head : single(head))];
  return [head.split(" ").map((w, i, all) => (i === all.length - 1 ? single(w) : w)).join(" ")];
}

type Entry = { fdcId?: unknown; description?: unknown; finalFoodInputFoods?: unknown };

function ingredients(f: Entry): string[] {
  const list = Array.isArray(f.finalFoodInputFoods) ? (f.finalFoodInputFoods as { foodDescription?: unknown; rank?: unknown }[]) : [];
  const inOrder = list.filter((x) => x && typeof x.foodDescription === "string").sort((a, b) => Number(a.rank) - Number(b.rank));
  return [...new Set(inOrder.flatMap((x) => tidyIngredient(x.foodDescription as string)))];
}

const MAX_SOMETIMES = 6;

/**
 * USDA's recipe for a dish, or null when it has none by that name. Only the same words count as the same dish: the nearest
 * match would be a different one. What a version with one more word adds ("cream of", "canned") is a "sometimes".
 * Throws on a body that isn't a search result, so a refusal is never read as "USDA has nothing".
 */
export function parseUsdaRecipe(name: string, json: unknown): UsdaRecipe | null {
  const list = json && typeof json === "object" ? (json as { foods?: unknown }).foods : undefined;
  if (!Array.isArray(list)) throw new Error("unexpected USDA response");
  const want = dishWords(name);
  if (want.length < MIN_WORDS) return null;
  const known = (list as Entry[])
    .filter((f) => f && typeof f === "object" && typeof f.description === "string")
    .map((f) => ({ f, title: String(f.description), words: dishWords(String(f.description)), made: ingredients(f) }))
    .filter((x) => x.made.length > 0 && want.every((w) => x.words.includes(w)));
  // USDA files soups under "Soup", a word a menu often leaves out: "Cream of tomato", "Clam chowder".
  const own = known.find((x) => x.words.length === want.length) || known.find((x) => x.words.length === want.length + 1 && x.words[0] === "soup" && !want.includes("soup"));
  if (!own) return null;
  const extra = [...new Set(known.filter((x) => x.words.length === own.words.length + 1).flatMap((x) => x.made))].filter((n) => !own.made.includes(n));
  const food = (often: UsualFood["often"]) => (n: string): UsualFood => ({ name: n, often, late: false, by: "usda", dish: own.title });
  return {
    dish: own.title,
    url: FDC_PAGE + encodeURIComponent(String(own.f.fdcId ?? "")) + "/nutrients",
    foods: [...own.made.map(food("usually")), ...extra.slice(0, MAX_SOMETIMES).map(food("sometimes"))],
  };
}

/** Ask USDA for a dish's recipe. Only the words of its name are sent. */
export async function fetchUsdaRecipe(name: string, opts: { apiKey: string; fetchImpl?: typeof fetch }): Promise<UsdaRecipe | null> {
  if (dishWords(name).length < MIN_WORDS) return null;
  return parseUsdaRecipe(name, await askFdc(usdaRecipeUrl(name), opts));
}
