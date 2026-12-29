/*
 * Builds public/usda-dishes.json: what USDA's survey recipes say everyday dishes are made with.
 *
 *   node scripts/usda-dishes.mjs surveyDownload.json
 *
 * The input is the "FNDDS" JSON file from https://fdc.nal.usda.gov/download-datasets (public domain). USDA puts out a new
 * one about every two years. The output holds only dish names, ids and ingredient names.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dishKey, dishWords, plain, single } from "../lib/dish-words.ts";

/* ---------- Ingredient names in plain words ---------- */

/** Whole names that read badly, or that stand for a mix. An empty list leaves the ingredient out. */
const WHOLE = {
  mirepoix: ["onion", "carrot", "celery"],
  "table fat": ["butter or margarine"],
  "oil or table fat": ["oil or butter"],
  fat: ["cooking fat"],
  "animal fat": ["bacon grease"],
  "animal fat or drippings": ["meat drippings"],
  "industrial oil": ["vegetable oil"],
  "shortening industrial": ["shortening"],
  "breading or batter": ["breading or batter"],
  "classic mixed vegetables": ["mixed vegetables"],
  "coriander (cilantro) leaves": ["cilantro"],
  "chickpeas (garbanzo beans": ["chickpeas"],
  "balsam-pear (bitter gourd)": ["bitter melon"],
  "soy sauce made from soy and wheat (shoyu)": ["soy sauce"],
  "broadbeans (fava beans)": ["fava beans"],
  "cheese and queso": ["cheese"],
  "gordita/sope shell": ["corn masa shell"],
  "pancakes plain": ["pancakes"],
  "margarine-like": ["margarine"],
  "water chesnut": ["water chestnuts"],
  waterchestnuts: ["water chestnuts"],
  "butter oil": ["butter"],
  "ginger root": ["ginger"],
  catsup: ["ketchup"],
  jams: ["jam"],
  "jams and preserves": ["jam"],
  jellies: ["jelly"],
  "vitamin d": [],
  "vitamin b-12": [],
  calcium: [],
  infant: [],
};
/** Tidied names that need one more step. */
const AFTER = {
  "mayonnaise dressing": "mayonnaise", "mayonnaise-like dressing": "mayonnaise-style dressing", "mayonnaise type dressing": "mayonnaise-style dressing",
  "crumbs bread": "breadcrumbs", "stuffing bread": "bread stuffing", "salsa sauce": "salsa", "cucumber pickles": "pickles", "pickled olives": "olives",
  "pam cooking spray oil": "cooking spray", "distilled vinegar": "vinegar", "broth soup": "broth", "chinese (pak-choi) cabbage": "bok choy", "bouillon cubes and granules soup": "bouillon",
  "coriander leaf": "cilantro", laver: "seaweed", kelp: "seaweed", wakame: "seaweed", "corn-based": "corn chips", white: "white fish", hard: "hard candy", "standard snack-type crackers": "crackers",
  "sandwich-type crackers": "crackers", "crispbread crackers": "crackers", "saltines crackers": "saltines", "matzo crackers": "matzo", "vegetable with beef broth soup": "vegetable beef soup",
  "sesame butter": "tahini", "sunflower seed kernels": "sunflower seeds", "sesame seed kernels": "sesame seeds",
  "pumpkin and squash seed kernels": "pumpkin seeds", "protein powder whey based": "protein powder", "pan dulce bread": "pan dulce", "red or cayenne pepper": "cayenne pepper",
  "queso fresco cheese": "queso fresco", "queso seco cheese": "queso seco", "ice type": "ice pop", "juice type": "juice pop", instant: "instant coffee", "parmesan cheese topping": "parmesan cheese", "flavors other than fruit yogurt": "yogurt", "macaroni and cheese dinner with dry sauce mix": "macaroni and cheese",
};
/** Kinds USDA puts first and names after a comma: "Cheese, cheddar" is cheddar cheese. */
const KIND = {
  cheese: "cheese", oil: "oil", vinegar: "vinegar", bread: "bread", rice: "rice", sauce: "sauce", nuts: "", beans: "beans", squash: "squash",
  peppers: "pepper", lettuce: "lettuce", cabbage: "cabbage", noodles: "noodles", mushrooms: "mushrooms", crackers: "crackers", syrups: "syrup",
  "salad dressing": "dressing", seeds: "seeds", olives: "olives", pickles: "pickles", tortillas: "tortillas", rolls: "rolls", yogurt: "yogurt", tea: "tea",
};
/** Words after a comma that say how a food was stored, cut or prepared, not which food it is. */
const STATE =
  /(?:^|[^a-z])(?:raw|cooked|boiled|baked|roasted|fried|grilled|steamed|canned|frozen|fresh|dried|dry|powdered|nfs|ns|natural|commercial|commercially|regular|enriched|unenriched|whole|plain|table|granulated|ready|prepared|drained|solids|unsalted|salted|with|without|no|all|salad|composite|home|homemade|tap|low|reduced|light|fat|nonfat|part|lean|and|or|unprepared|domestic|imported|sliced|chopped|mature|immature|uncooked|restaurant|bottled|pasteurized process|pasteurized|industrial|hydrogenated|made|from|iceberg)(?:[^a-z]|$)|\d/;
/** Foods filed by kind that are better known by what follows: "Fish, salmon, Atlantic", "Spices, cumin seed". */
const BY_NEXT = new Set(["fish", "mollusks", "crustaceans", "spices", "leavening agents", "snacks", "candies", "sweeteners", "nuts", "beverages", "alcoholic beverage", "cereals", "fast foods", "fast food", "restaurant", "school lunch", "game meat", "seaweed", "toppings", "seeds", "berries", "frozen novelties", "puddings"]);
/** Which part of a second word is the useful one, for a few that USDA words oddly. */
const NEXT = [
  [/^cumin seed$/, "cumin"], [/^(?:cooking )?wine$|^wine, table$|^table$/, "wine"], [/^pepper$/, "pepper"], [/^baking powder.*/, "baking powder"], [/^baking soda.*/, "baking soda"], [/^yeast.*/, "yeast"],
  [/^tortilla chips?$/, "tortilla chips"], [/^potato chips?$/, "potato chips"], [/^tuna.*/, "tuna"], [/^salmon.*/, "salmon"], [/^shrimp.*/, "shrimp"], [/^crab.*/, "crab"], [/^clam.*/, "clams"], [/^oyster.*/, "oysters"], [/^scallop.*/, "scallops"],
];

export function tidyIngredient(usda) {
  const whole = plain(usda).replace(/^low sodium: /, "").replace(/, for use on a sandwich$/, "").replace(/,? as ingredient(?: in .*)?$/, "").replace(/\s+/g, " ").trim();
  const parts = whole.split(",").map((p) => p.trim()).filter(Boolean);
  let [head = "", ...rest] = parts;
  head = head.replace(/ as ingredient(?: in .*)?$/, "");
  if (head in WHOLE) return WHOLE[head];
  const has = (re) => rest.some((p) => re.test(p));
  const first = (re) => rest.map((p) => p.match(re)?.[0]).find(Boolean);
  // Words a food-safety rule turns on are kept: a sprouted bean is a sprout, and sliced deli ham is not a baked one.
  if (has(/^sprouted$/)) return [/^(?:alfalfa|radish|broccoli)/.test(head) ? head.split(" ")[0] + " sprouts" : "bean sprouts"];
  if (/^(?:ham|roast beef|chicken breast|turkey breast|turkey|chicken|beef)$/.test(head) && has(/(?:^|[^a-z])deli(?:[^a-z]|$)|pre-?packaged|luncheon/)) return ["deli " + head.replace(" breast", "")];
  if (head === "frankfurter" || head === "hot dog") return [has(/meatless/) ? "veggie dog" : "hot dog"];
  if (head === "salad dressing" && has(/blue|roquefort/)) return ["blue cheese dressing"];
  if (/^(?:fish|salmon|trout|herring|mackerel)$/.test(head) && has(/smoked|kippered|lox/)) return ["smoked " + (head === "fish" ? (rest[0] ?? "fish").split(" ")[0] : head)];
  if (head === "pork" && has(/^salt pork$/)) return ["salt pork"];
  if (head === "water" || (head === "beverages" && has(/^water/))) return [];
  if (head === "tomato products") return ["tomato " + (first(/puree|paste|sauce/) || "sauce")];
  if (/^sugars?$/.test(head)) return [has(/brown/) ? "brown sugar" : has(/powdered/) ? "powdered sugar" : "sugar"];
  if (head === "flour" || /^wheat flours?$/.test(head)) {
    const kind = first(/^(?:rice|corn|almond|oat|rye|buckwheat|potato|soy|tapioca|cassava|barley)(?= |$)/);
    return [kind ? kind + " flour" : "flour"];
  }
  if (head === "cream") return [has(/whipp|heavy/) ? "heavy cream" : has(/sour/) ? "sour cream" : has(/half and half/) ? "half and half" : "cream"];
  if (head === "milk") return [has(/buttermilk/) ? "buttermilk" : has(/condensed/) ? "condensed milk" : has(/evaporated/) ? "evaporated milk" : "milk"];
  if (head === "egg" || head === "eggs") return [has(/^whites?/) ? "egg white" : has(/^yolks?/) ? "egg yolk" : "egg"];
  if (head === "soup") {
    const base = first(/^(?:chicken|beef|vegetable|fish) (?:broth|stock)/);
    const kind = has(/^stock$/) ? first(/^(?:chicken|beef|vegetable|fish)$/) : undefined;
    return [base || (kind ? kind + " stock" : rest[0] ? rest[0].replace(/ \(.*/, "") + " soup" : "soup")];
  }
  if (/^(?:beef|pork|lamb|turkey|chicken|veal|bison|duck|goose)(?: from whole)?$/.test(head)) {
    const meat = head.replace(" from whole", "");
    if (meat === "pork" && has(/bacon/)) return ["bacon"];
    if (meat === "pork" && has(/(?:^|[^a-z])ham(?:[^a-z]|$)/)) return ["ham"];
    if (meat === "beef" && has(/corned/)) return ["corned beef"];
    if (has(/^sausage|sausage$/)) return [meat + " sausage"];
    if (has(/liver/)) return [meat + " liver"];
    return [has(/ground/) ? "ground " + meat : meat];
  }
  if (/^syrups?$/.test(head)) return [has(/chocolate/) ? "chocolate syrup" : has(/maple/) ? "maple syrup" : has(/corn/) ? "corn syrup" : has(/grenadine/) ? "grenadine" : "syrup"];
  if (head === "sweeteners") return ["sweetener"];
  if (head === "puddings") return [has(/chocolate/) && !has(/except/) ? "chocolate pudding mix" : has(/vanilla/) ? "vanilla pudding mix" : "pudding mix"];
  if (head === "yogurt") return [has(/greek/) ? "greek yogurt" : "yogurt"];
  if (/^fast foods?$/.test(head) && has(/^pizza chain$/)) return [has(/pepperoni/) ? "pepperoni pizza" : "cheese pizza"];
  if (head === "beverages" && rest[0] === "carbonated") return [first(/club soda|tonic water|ginger ale|root beer|lemon-lime|cola/)?.replace("lemon-lime", "lemon-lime soda") ?? "soda"];
  // A maker or a cuisine comes first here, and the food after it.
  if (/^(?:candies|restaurant|beverages|snacks|cereals)$/.test(head)) while (rest.length > 1 && /^(?:mars snackfood us|nestle|hersheys?|quaker|the coca-cola company|minute maid|chinese|mexican|italian|latino|family style)$/.test(rest[0])) rest = rest.slice(1);
  if (/^(?:restaurant|fast foods?|school lunch)$/.test(head)) return rest[0] ? [rest[0].replace(/ \(.*/, "")] : [];
  if (head === "pancakes" && has(/mix/)) return ["pancake mix"];
  if (head === "spices" && rest[0] === "pepper") return [(rest[1] ? rest[1] + " " : "") + "pepper"];
  if (BY_NEXT.has(head)) {
    // "Fish, NS as to type, fried" names no kind of fish.
    let next = rest.find((p) => !STATE.test(p)) ?? (/^(?:fish|berries|seaweed|seeds|nuts)$/.test(head) || !rest[0] || STATE.test(rest[0].split(" ")[0]) ? head : rest[0]);
    if (head === "alcoholic beverage") {
      const wine = first(/^(?:red|white|rose|dessert)(?= |$)/);
      if (has(/wine/) || /wine/.test(next)) return [wine && wine !== "dessert" ? wine + " wine" : "wine"];
      next = next.replace(/^distilled$/, "liquor");
    }
    for (const [re, to] of NEXT) if (re.test(next)) return [to];
    return [next.replace(/ \(.*/, "")];
  }
  const which = rest.find((p) => !STATE.test(p) && p.length <= 26);
  if (head in KIND) {
    const kind = KIND[head];
    if (!which) return [head];
    return [(which.includes(kind) || !kind ? which : which + " " + kind).replace(/ \([^)]*\)?/g, "")];
  }
  return [head.replace(/ \([^)]*\)?/g, "").trim()];
}

/** One spelling for foods USDA lists both ways: "Onions" and "Onion". Things sold or used by the many keep their s. */
const MANY = /(?: and [a-z]+|beans|breadcrumbs|kernels|saltines|puffs|sticks|peas|chips|noodles|sprouts|greens|oats|lentils|vegetables|nuggets|crackers|croutons|capers|clams|oysters|scallops|mussels|chives|grits|chickpeas|seeds|olives|pickles|raisins|nuts|almonds|peanuts|walnuts|pecans|cashews|mushrooms|tortillas|rolls|berries|cherries|grapes|dates|drippings|leaves|shoots|chestnuts|bits|strips|wings|tenders|fries|preserves|edamame|molasses|hummus|asparagus|couscous|octopus|swiss|spinach|marshmallows|sprinkles|jams|jellies|spices|legs|cookies|doughnuts|pancakes|bagels|muffins|croissants|cones|flakes|macaroni)$/;
export const tidy = (usda) => tidyIngredient(usda).map((n) => AFTER[n] ?? n).map((n) => (MANY.test(n) ? n : n.replace(/[a-z]+$/, single)));

/* ---------- Dish names ---------- */

/** A part of a dish's name that says how one version differs, not which dish it is. */
const VERSION =
  /^(?:nfs|ns as to .*|ns|plain|made with .*|(?:with|no|with or without) (?:added )?(?:fat|dressing).*|no added fat|fat added.*|fat not added.*|home ?made|home recipe|(?:from )?(?:home recipe|restaurant|fast food|fresh|frozen|canned|school|pre-?cooked|mix|dry mix|a mix|powdered|other sources).*|cafeteria.*|prepared with .*|ready-to-heat.*|reduced sodium|low sodium|(?:thin|medium|thick|stuffed|regular) crust|on (?:white|wheat|bun|white bun|wheat bun|white bread|wheat bread))$/;
/** The version that stands for the dish: the one USDA leaves unsaid, then the ordinary ones, and a diet or packaged one last. */
const standing = (parts) => {
  const v = parts.filter((p) => VERSION.test(p));
  if (!v.length) return 0;
  if (v.some((p) => /fat free|light|reduced|low|diet|sugar free/.test(p))) return 5;
  if (v.some((p) => /frozen|canned|school|cafeteria|ready-to-heat|mix/.test(p))) return 4;
  if (v.some((p) => /restaurant|fast food/.test(p))) return 3;
  return v.some((p) => /^(?:nfs|ns)/.test(p)) ? 1 : 2;
};

/**
 * Each way a name with "or" can be read. "Chicken or turkey salad" is a chicken salad and a turkey salad. `not` holds the
 * choices a reading leaves out: USDA's one recipe for eggs "with potatoes and/or onions" can't say eggs with onions have potatoes.
 */
function readings(part) {
  // Two whole names, unlike every other "or" in the file.
  if (/^egg omelet or scrambled egg/i.test(part)) return [part.replace(/ or scrambled egg/i, ""), part.replace(/egg omelet or /i, "")].flatMap(readings);
  const m = part.match(/^(.*?)([^\s,/]+)(?:\/| (?:and\/)?or )([^\s,/]+)(.*)$/);
  if (!m) return [{ t: part, not: [] }];
  const without = (keep, drop) => readings(m[1] + keep + m[4]).map((x) => ({ t: x.t, not: [...x.not, ...dishWords(drop)] }));
  return [...without(m[2], m[3]), ...without(m[3], m[2])];
}

/** Soups that go by one word. For any other, "tomato" or "tortilla" on a plate is the food and not the soup. */
const ONE_WORD_SOUP = /^(?:bisque|borscht|bouillabaisse|gazpacho|menudo|minestrone|mulligatawany|pepperpot|pho|pozole|vichyssoise)$/;
/** A dish named by its first word: "Lasagna with meat", "Reuben sandwich". Not "Bacon biscuit" or "French onion". */
const LEADS = /^[a-z']+(?:$| (?:with|in|made|bowl|sandwich|sauce)(?: |$))/;

function names(food) {
  const parts = food.description.split(",").map((p) => p.trim());
  const kept = parts.filter((p, i) => i === 0 || !VERSION.test(plain(p)));
  let out = [{ t: [], not: [] }];
  for (const p of kept) out = out.flatMap((o) => readings(p).map((r) => ({ t: [...o.t, r.t], not: [...o.not, ...r.not] })));
  const main = out.map((o) => ({ n: o.t.join(" "), not: o.not, leads: LEADS.test(plain(o.t[0])) }));
  // USDA files soups under "Soup", a word a menu often leaves out.
  const short = /^soup$/i.test(parts[0]) && kept.length > 1 ? out.map((o) => ({ n: o.t.slice(1).join(" "), not: o.not })).filter((x) => dishWords(x.n).length > 1 || ONE_WORD_SOUP.test(plain(x.n))) : [];
  // The words another name must hold to be the same dish. USDA also lists under a dish what it counts as that dish: crab soup
  // under clam chowder, broccoli quiche under spinach quiche.
  const whole = /^(?:soup|stew|salad|sandwich|pie|cake|bread|sauce|dip|rice|pasta|pizza|egg|cookie|candy|taco|roll|potato|chicken|beef|pork|fish|turkey)s?$/i.test(kept[0]) ? kept.slice(0, 2).join(" ") : kept[0];
  const needs = readings(whole).map((x) => dishWords(x.t));
  const other = food.foodAttributes
    .filter((a) => a.foodAttributeType?.name === "Additional Description")
    .map((a) => String(a.value))
    // "Beef stew, NFS" is USDA's own word for the plain form of the dish.
    .filter((v) => /, ?nfs$/i.test(v) || needs.some((n) => n.length > 0 && n.every((w) => dishWords(v).includes(w))))
    .map((v) => v.replace(/,? ?(?:nfs|ns as to .*)$/i, ""))
    // One word is enough only when the dish's own name holds it: "pho" for "Soup, pho, with meat".
    .filter((v) => dishWords(v).length > 1 || dishWords(food.description).includes(dishWords(v)[0]));
  return { main, short, other, standing: standing(parts.slice(1).map(plain)) };
}

/** Kinds of food that are not dishes a person would photograph or order. */
const SKIP = /formula|frozen meal|baby|cereal|not included|protein and nutritional powders|human milk|supplement/i;

export function build(foods) {
  const ingredients = [];
  const at = new Map();
  const index = (n) => {
    if (!at.has(n)) at.set(n, ingredients.push(n) - 1);
    return at.get(n);
  };
  // Some dishes are made of USDA's own versions of them. "Chili, NFS" is "Chili with meat and beans", and "Nachos, NFS" is half
  // cheese nachos and half beef nachos: what the versions share is in the dish, and what they don't is only sometimes in it.
  const byTitle = new Map(foods.map((f) => [f.description, f]));
  const kind = (title) => dishWords(title.split(",")[0])[0];
  /** USDA's blends, standing for what different cooks use. Each part with a fair share is only sometimes in the dish. */
  const blend = (i) => {
    if (!/^(?:vegetables as ingredient in|cheese and queso as ingredient|breakfast meat as ingredient)/i.test(i.foodDescription)) return [];
    const parts = byTitle.get(i.foodDescription)?.inputFoods ?? [];
    const all = parts.reduce((t, x) => t + (x.ingredientWeight ?? 0), 0);
    return [...parts].sort((a, b) => b.ingredientWeight - a.ingredientWeight).filter((x) => x.ingredientWeight >= all / 10).flatMap((x) => tidy(x.foodDescription));
  };
  const recipe = (f, depth = 0) => {
    const list = [...(f.inputFoods ?? [])].sort((a, b) => (b.ingredientWeight ?? 0) - (a.ingredientWeight ?? 0));
    const version = (i) => {
      const other = depth < 4 ? byTitle.get(i.foodDescription) : undefined;
      return other && other !== f && (list.length === 1 || kind(other.description) === kind(f.description)) ? recipe(other, depth + 1) : undefined;
    };
    const versions = list.map(version).filter(Boolean);
    const shared = versions.length ? versions[0].made.filter((n) => versions.every((v) => v.made.includes(n))) : [];
    const made = [...new Set([...shared, ...list.filter((i) => !version(i)).flatMap((i) => tidy(i.foodDescription))])];
    return { made, maybe: [...new Set([...list.flatMap(blend), ...versions.flatMap((v) => [...v.made, ...v.maybe])])].filter((n) => !made.includes(n)) };
  };
  const all = foods
    .filter((f) => !SKIP.test(f.wweiaFoodCategory?.wweiaFoodCategoryDescription ?? "") && !SKIP.test(plain(f.description)))
    .map((f) => {
      const r = recipe(f);
      const named = names(f);
      // Some of USDA's dishes are made from themselves, ready-made: an egg roll from "Egg rolls, frozen".
      const own = new Set([...named.main.map((x) => x.n), ...named.other].map(dishKey));
      // What is left of a plain food's recipe is oil and salt, which says nothing.
      const others = r.made.filter((n) => !own.has(dishKey(n) || n));
      return { title: f.description, id: f.fdcId, code: f.foodCode, made: others.length < Math.min(r.made.length, 3) ? [] : others, maybe: r.maybe, ...named };
    });
  // A dish USDA has only ready-made says nothing about what is in it. Its name is kept, so its fancier versions can't stand in for it.
  const bare = new Set(all.filter((f) => f.made.length < 2).flatMap((f) => f.main.map((x) => dishKey(x.n))));
  const made = all.filter((f) => f.made.length > 1);

  // Foods that go by one word. "Tomato" on a plate is a tomato, not a tomato sandwich.
  const plainFoods = new Set(made.flatMap((f) => f.made).map(dishWords).filter((w) => w.length === 1).map((w) => w[0]));
  // Nor is one of these words a dish, though a name in the file starts with it.
  for (const w of ["dried", "flounder", "green", "italian", "mutton", "pastry", "relish", "stewed", "white", "zucchini"]) plainFoods.add(w);

  // Every dish filed under each key: by its own name first, then by another name USDA gives it.
  const byKey = new Map();
  // And under each shorter name it starts with: "Lasagna with meat" is one of USDA's versions of "Lasagna".
  const family = new Map();
  /** A dish read one way: the choices that reading leaves out are only sometimes in it. */
  const read = (f, not) => {
    const out = (n) => dishWords(n).some((w) => not.includes(w));
    return not.length ? { ...f, made: f.made.filter((n) => !out(n)), maybe: [...new Set([...f.made.filter(out), ...f.maybe])] } : f;
  };
  const put = (map, key, item) => {
    if (!key) return;
    const list = map.get(key) ?? map.set(key, []).get(key);
    if (!list.some((x) => x.f.id === item.f.id)) list.push(item);
  };
  for (const f of made) {
    for (const { n, not, leads } of f.main) {
      const as = read(f, not);
      put(byKey, dishKey(n), { f: as, rank: f.standing });
      const words = dishWords(n);
      for (let k = leads && !plainFoods.has(words[0]) ? 1 : 2; k < words.length; k++) put(family, dishKey(words.slice(0, k).join(" ")), { f: as });
    }
    for (const { n, not } of f.short) if (!bare.has(dishKey(n))) put(byKey, dishKey(n), { f: read(f, not), rank: 8 });
    for (const n of f.other) put(byKey, dishKey(n), { f, rank: 9 });
  }

  const dishes = [];
  const seen = new Map();
  const keys = {};
  const add = (key, title, id, usually, sometimes, versions) => {
    const entry = [title, id, usually.map(index), sometimes.slice(0, 6).map(index), ...(versions ? [versions] : [])];
    const same = JSON.stringify(entry);
    if (!seen.has(same)) seen.set(same, dishes.push(entry) - 1);
    keys[key] = seen.get(same);
  };
  /** How many of these dishes hold each food, most first. */
  const tally = (list, foods = (f) => f.made) => {
    const n = new Map();
    for (const f of list) for (const x of foods(f)) n.set(x, (n.get(x) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1]);
  };

  for (const [key, list] of [...byKey].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    list.sort((a, b) => a.rank - b.rank || a.f.title.length - b.f.title.length || (a.f.code < b.f.code ? -1 : 1));
    const own = list[0];
    // What other versions add is a "sometimes", and so is what one more word in the name adds: "cream of". A dish known
    // only by another name brings none.
    const others = own.rank === 9 ? [] : list.filter((x) => x.rank < 9 && x !== own).map((x) => x.f);
    const said = key.split(" ");
    const near = own.rank === 9 || !key.includes(" ") ? [] : made.filter((f) => !others.some((o) => o.id === f.id) && f.id !== own.f.id && [...f.main, ...f.short].some(({ n }) => { const w = dishWords(n); return w.length === said.length + 1 && said.every((x) => w.includes(x)); }));
    const extra = [...own.f.maybe, ...tally(others).map(([n]) => n), ...tally(near).map(([n]) => n)].filter((n, i, all) => !own.f.made.includes(n) && all.indexOf(n) === i && !dishWords(n).every((w) => said.includes(w)));
    add(key, own.f.title, own.f.id, own.f.made, extra);
  }

  // A name USDA has only in versions: what most of them hold is "usually", and what some hold is "sometimes".
  for (const [key, list] of [...family].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (key in keys) continue;
    // Longer runs of words, and USDA's "including" and "other than", are its filing and not anything a menu says.
    if (bare.has(key) || key.split(" ").length > 3 || /(?:^| )(?:including|excluding|other|than|not|added|based|any|eaten|skin)(?: |$)/.test(key)) continue;
    const all = list.map((x) => x.f);
    // One word that only names a plain food ("Carrots, cooked, with butter") isn't a dish.
    if (!key.includes(" ") && all.filter((f) => f.made.length >= 3).length < all.length / 2) continue;
    const n = tally(all);
    const usually = n.filter(([x, c]) => c >= all.length * 0.6 && dishKey(x) !== key).map(([x]) => x);
    if (usually.length < 2) continue;
    const first = [...all].sort((a, b) => a.standing - b.standing || a.title.length - b.title.length)[0];
    if (all.length === 1 && dishWords(first.title).length > key.split(" ").length + 3) continue;
    if (all.length === 1) add(key, first.title, first.id, first.made, first.maybe);
    else {
      const some = tally(all, (f) => new Set([...f.made, ...f.maybe])).filter(([x, c]) => !usually.includes(x) && c >= Math.max(2, all.length * 0.1));
      add(key, first.title, first.id, usually, some.map(([x]) => x), all.length);
    }
  }
  return { ingredients, dishes, keys };
}

if (process.argv[1]?.endsWith("usda-dishes.mjs")) {
  const [, , from, to = new URL("../public/usda-dishes.json", import.meta.url)] = process.argv;
  const file = JSON.parse(readFileSync(from, "utf8"));
  const foods = file.SurveyFoods;
  const release = foods[0].publicationDate;
  const out = { source: "USDA FoodData Central, Food and Nutrient Database for Dietary Studies", release, ...build(foods) };
  writeFileSync(to, JSON.stringify(out) + "\n");
  console.log(`${out.dishes.length} dishes under ${Object.keys(out.keys).length} names, ${out.ingredients.length} ingredients, USDA release ${release}`);
}
