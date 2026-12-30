/*
 * What a food's own name says about it. The photo reader names foods well, but it ties some of them to the wrong rule,
 * such as feta to queso fresco. So a tie is held against the food's name here, in code, before anything is flagged.
 * Every function takes text that has been through norm(): lower case, no accents.
 */
import type { Hint, Sighting, UsualFood } from "@/lib/rules/types";

export const MEAT = /(?<![a-z])(?:meat|beef|pork|chicken|turkey|lamb|veal|duck|goat|venison|bison|sausages?|chorizo|bacon|ham|steaks?|burgers?|meatballs?|brisket|ribs|carnitas|barbacoa|gyro)(?![a-z])/;
export const FISH =
  /(?<![a-z])(?:fish|whitefish|salmon|tuna|cod|tilapia|halibut|trout|herring|mackerel|eel|snapper|sea ?bass|branzino|mahi|haddock|pollock|catfish|swordfish|flounder|sole|monkfish|yellowtail|shrimps?|prawns?|crab|crawfish|crayfish|langoustines?|lobster|clams?|cockles?|mussels?|oysters?|scallops?|squid|calamari|octopus|seafood|shellfish)(?![a-z])/;
export const EGG = /(?<![a-z])eggs?(?![a-z])/;
/** Words that make a meat, fish or egg name something else. */
export const NOT_ANIMAL = /plant[- ]based|vegan|vegetarian|veggie|meatless|(?<![a-z])(?:soy|tofu|seitan|tempeh|mock|imitation|substitute|broth|stock|sauce|noodles?)(?![a-z])/;

/** Cheese, mushrooms and plants whose names hold an animal's. They are taken out of a name before it is read, so "ham and goat cheese" is still ham. */
const NAMED_AFTER =
  /(?<![a-z])(?:goat(?:'?s)?[- ](?:milk[- ])?(?:cheese|milk|feta|yogurt|yoghurt|butter|kefir|curd)|(?:king )?oyster (?:mushroom|cracker)s?|crab[- ]?apples?|lamb'?s (?:lettuce|quarters)|(?:celery|romaine|lettuce|kale|chard) ribs?|ribs? of (?:celery|romaine|lettuce|kale|chard))(?![a-z])/g;
export const withoutNamesakes = (food: string) => food.replace(NAMED_AFTER, " ");

/* ---------- Meat that looks undercooked ---------- */

/** Fresh meat. Cured, smoked and deli meats are pink by nature, and salmon and shrimp are pink cooked or not. */
const FRESH_MEAT = /(?<![a-z])(?:beef|steaks?|pork|chicken|turkey|lamb|veal|duck|venison|bison|ground meat|(?:cheese|ham)?burgers?|patt(?:y|ies)|meatballs?)(?![a-z])/;
const PINK_BY_NATURE = /(?<![a-z])(?:ham|bacon|sausages?|salami|cured|corned|smoked|deli|pastrami|jerky|hot dogs?|brisket|barbecued?|bbq|brined?|sauce|gravy|spread|broth|stock)(?![a-z])/;
const LOOKS_RAW = /(?<![a-z])(?:raw(?! (?:[a-z]+ )?(?:onions?|garlic|vegetables?|veggies|carrots?|cabbage|greens|spinach|peppers?|radish(?:es)?|salad|nuts|honey)(?![a-z]))|rare|bloody|undercooked|pink(?! (?:pepper|salt|onion|radish|pickle|sauce)))(?![a-z])/;
/** Pink because it was cured or smoked. A sausage that is called raw is still raw. */
const curedNotRaw = (food: string) => PINK_BY_NATURE.test(food) && !/(?<![a-z])(?:raw|undercooked|bloody)(?![a-z])/.test(food);
const SAYS_RAW = /(?<![a-z])(?:raw|rare|bloody|undercooked|tartare?|carpaccio)(?![a-z])/;
/** Meat that has to be cooked past pink. A steak or a roast can be pink at 145°F, which is where CDC sets whole cuts. */
const NEVER_PINK = /(?<![a-z])(?:ground|patt(?:y|ies)|(?:cheese|ham)?burgers?|meatballs?|chicken|turkey)(?![a-z])/;
/** Red or purple counts only where the words say it is the inside. Tandoori chicken and meatballs in sauce are red outside. */
const DEEP = "(?:red|reddish|purple|purplish|maroon)";
const DEEP_INSIDE = new RegExp(`(?<![a-z])(?:${DEEP}[- ](?:inside|interior|middle|cent(?:er|re)(?:e?d)?)|(?:inside|interior|middle|cent(?:er|re)) (?:is |looks )?${DEEP})(?![a-z])`);
/** A patty that is itself red or purple. Raw beef can be purple, and so can beets, so it is never more than a question. */
const DEEP_PATTY = new RegExp(`(?<![a-z])${DEEP} (?:(?:burger|hamburger|beef|meat) )?(?:patt(?:y|ies)|ground (?:meat|beef|pork|turkey|chicken|lamb))(?![a-z])`);
/** A burger or patty built on a plant. One that names an animal too is meat. */
const PLANT_PATTY = /(?<![a-z])(?:beets?|beetroot|beans?|lentils?|chickpeas?|mushrooms?|portobello|quinoa|vegetables?)(?![a-z])/;
const NAMES_ANIMAL = /(?<![a-z])(?:meat|beef|steaks?|pork|chicken|turkey|lamb|veal|duck|venison|bison)(?![a-z])/;
/**
 * What the reader's own words for a fresh meat say about how far it was cooked. "plain": raw, rare, or ground meat or
 * poultry that is pink or red inside. "maybe": a whole cut that is, or a patty of a color a photo can't settle.
 * The same burger was read as a "dark purple patty" and raised nothing (29 December 2026).
 */
export function undercooked(food: string): "plain" | "maybe" | null {
  const inside = LOOKS_RAW.test(food) || DEEP_INSIDE.test(food);
  if ((!inside && !DEEP_PATTY.test(food)) || !FRESH_MEAT.test(withoutNamesakes(food)) || curedNotRaw(food) || NOT_ANIMAL.test(food)) return null;
  if (PLANT_PATTY.test(food) && !NAMES_ANIMAL.test(food)) return null;
  return inside && (SAYS_RAW.test(food) || NEVER_PINK.test(food)) ? "plain" : "maybe";
}

/* ---------- Doneness, in the words people type ---------- */

const NOT_DONE = "(?:under[- ]?cooked|underdone|half[- ]cooked|barely cooked|not (?:fully |all the way |quite )?(?:cooked|done)(?: (?:through|all the way))?)";
/** Up to two words between the doneness and the food: "runny scrambled eggs". A joining word means it belongs to something else. */
const BETWEEN = "(?:(?!(?:and|with|over|on|in|or|n) )[a-z-]+ ){0,2}";
/** What can stand between the food and a doneness that follows it: "eggs, a bit runny". */
const THEN = "[ ,(:|-]+(?:(?:that|which|is|are|still|left|cooked|served|a|bit|little|slightly|very|too) ){0,3}";
const EGGS = "(?:eggs?|yolks?|omelett?es?|omelets?|frittatas?)";
const RUNNY = new RegExp(`(?<![a-z])(?<!(?:not|no|never|without|n't) )(?:runny|${NOT_DONE}) ${BETWEEN}${EGGS}(?![a-z])|(?<![a-z])${EGGS}${THEN}(?:runny|${NOT_DONE})(?![a-z])(?! (?!yolks?|whites?|cent(?:er|re)|middle|inside)[a-z])`);
const SOFT_SCRAMBLE = new RegExp(`(?<![a-z])(?:soft|wet|loose)(?:ly)?[- ]scrambled?(?: ${EGGS})?(?![a-z])|(?<![a-z])scrambled eggs?${THEN}(?:soft|wet|loose)(?![a-z])(?! [a-z])`);
const MEATS = "(?:chicken|turkey|duck|pork|beef|steaks?|burgers?|hamburgers?|cheeseburgers?|patt(?:y|ies)|lamb|veal|venison|boar|bison|livers?|meat|meatballs?|sausages?)";
const CUT = "(?: (?:breasts?|thighs?|loins?|tenderloins?|chops?|medallions?|patt(?:y|ies)|livers?|roasts?))?";
const SAID_PINK = new RegExp(
  `(?<![a-z])(?<!(?:not|no|never|without|n't) )(?:${NOT_DONE} ${BETWEEN}${MEATS}|pink (?:(?:ground|fried|roast(?:ed)?|grilled|baked|bbq|leftover|cooked|sliced|calf'?s?|chicken|beef|pork) ){0,2}${MEATS})${CUT}(?![a-z])` +
    `|(?<![a-z])${MEATS}${CUT}${THEN}(?:pink|${NOT_DONE})(?: (?:inside|(?:in the )?(?:middle|cent(?:er|re))|interior))?(?![a-z])(?! [a-z])`,
);

/**
 * An egg or a meat typed with its doneness, in either order: "runny scrambled eggs", "chicken, pink inside". The rule's own
 * words have to sit side by side, so these came back as "Name only" (30 December 2026). `why` is empty when the words are
 * plain. When it isn't, they leave it open, and the card asks: a soft scramble, or a whole cut that can be pink at 145°F.
 */
export function saidUnderdone(rule: "raw_egg" | "raw_meat", typed: string): { words: string; why: string } | null {
  if (NOT_ANIMAL.test(typed) && !/broth|stock|sauce|noodle/.test(typed)) return null;
  if (rule === "raw_egg") {
    const plain = typed.match(RUNNY);
    if (plain) return { words: tidy(plain[0]), why: "" };
    const soft = typed.match(SOFT_SCRAMBLE);
    return soft ? { words: tidy(soft[0]), why: "Soft or wet scrambled eggs can still be runny." } : null;
  }
  const pink = withoutNamesakes(typed).match(SAID_PINK);
  if (!pink) return null;
  const plain = NEVER_PINK.test(pink[0]) || new RegExp(NOT_DONE).test(pink[0]);
  return { words: tidy(pink[0]), why: plain ? "" : "A whole cut can still be pink at 145°F, so color alone doesn't settle it." };
}
const tidy = (words: string) => words.replace(/\s*\|\s*/g, ", ").trim();

/* ---------- A package of sliced deli meat, or something built with it ---------- */

/** The meats a deli counter slices whose names alone don't say so. Salami, bologna and the like are in the rule's own words. */
const SLICED_MEAT = /(?<![a-z])(?:turkey|hams?|chicken breasts?|roast(?:ed)? (?:thin sliced )?beef)(?![a-z])/;
/** How a deli meat's name describes it. Raw poultry is sold by its cut instead. */
const DELI_STYLE =
  /(?<![a-z])(?:(?:oven|honey|pan|slow|home ?style)[- ]?roasted|roasted|(?:[a-z]+[- ])?smoked|honey|maple|mesquite|hickory|applewood|black forest|virginia|cajun|jerk|chipotle|buffalo(?:[- ]style)?|pepper(?:ed|corn)?|cracked pepper|rotisserie|browned|golden|seasoned|cured|uncured|deli|sliced|slices|shaved|carved|carving board|thin|ultra[- ]thin|low[- ]sodium|(?:lower|reduced|less)[- ]sodium|no salt added)(?![a-z])/;
/** A curing or binding ingredient. Plain raw poultry has none, and a name of just "Turkey breast" can't tell the two apart. */
const DELI_INGREDIENT = /dextrose|carrageenan|sodium (?:nitrite|lactate|diacetate|erythorbate)|celery (?:powder|juice)|cultured (?:celery|dextrose|corn|cane)|vinegar|food starch|(?<![a-z])sugar/;
/** Meat sold raw, breaded, canned or already part of a hot dish. None of it is sliced deli meat. */
const OTHER_MEAT =
  /(?<![a-z])(?:steaks?|hocks?|shanks?|necks?|wings?|wingettes?|drum(?:stick|ette)?s?|legs?|thighs?|tails?|gizzards?|giblets?|tender(?:loin)?s?|fil+ets?|cutlets?|scall?op(?:ini|pini)|nuggets?|patt(?:y|ies)|strips?|fajitas?|diced|cubed?|cubes|chunks?|bites?|bits|pieces|pulled|shredded|breaded|battered|breading|fritters?|crispy|fried|popcorn|stuffed|stuffing|cordon|croquettes?|meat ?balls?|meat ?loaf|burgers?|ground|sausages?|kielbasa|bacon|jerky|sticks?|teriyaki|rings|melts?|dips?|skewers?|kabobs?|fries|canned|in water|cookies?|decorating|scrambl[a-z]*|egg ?wraps?|soups?|chili|chowder|stews?|broth|stock|bouillon|base|gravy|sauce|au jus|seasonings?|rub|marinade|marinated|brine|glaze|flavou?r(?:ed|ings?)?(?! (?:chicken|turkey|ham)(?![a-z]))|mix|dinners?|entrees?|meals?|bowls?|pies?|pizzas?|calzones?|stromboli|pockets?|burritos?|tacos?|taquitos?|quesadillas?|empanadas?|casserole|pasta|noodles?|rice|beans?|peas|potato(?:es)?|vegetables|macaroni|omelet(?:te)?s?|eggs?|quiche|breakfast|biscuits?|hash|spread|salad|deviled|potted|grilled|broiled|chips?|pickles?|pot roast|chuck|round roast(?! beef)|raw|uncooked|ready to cook|whole|half|halves|bone[- ]?in|smoked turkey (?:part|wing)s?|spiral(?:ly)?|butts?|country ham|fresh ham|vegan|vegetarian|veggie|meatless|unmeat|plant[- ]based|tofu|imitation|roast beef style)(?![a-z])/;
/** Sold raw by its cut, unless the same name also says it was smoked, roasted or made for the deli. */
const RAW_CUT = /(?<![a-z])(?:boneless|skinless|rib meat|family pack|value pack|air[- ]chilled|frozen|ice glazed|(?<!(?:beef|turkey|ham)[a-z, ]*)roasts?(?! (?:thin sliced )?beef)|portions?|halal chicken breasts?)(?![a-z])/;
const COOKED_STYLE = /(?<![a-z])(?:roasted|smoked|rotisserie|deli|browned|buffalo)(?![a-z])/;

const SANDWICH_WORD = /(?<![a-z])(?:sandwich(?:es)?|subs?|wraps?|hoagies?|heroe?s?|grinders?|paninis?|pinwheels?|sliders?|tortas?|wedges?|croissants?|ciabatta|focaccia|baguettes?|flatbreads?|pretzels?|(?:on|with) (?:(?:a|an|whole|whole[- ]grain|toasted|soft|artisan) )*(?:wheat|white|rye|multigrain|sourdough|pretzel|brioche|pumpernickel|hawaiian|roll|bun|bread|bagel))(?![a-z])/;
/** A sandwich that is hot by nature, or isn't built on cold cuts. */
const OTHER_SANDWICH =
  /(?<![a-z])(?:eggs?|breakfast|biscuits?|muffins?|sausages?|burgers?|patt(?:y|ies)|meat ?balls?|meat ?loaf|breaded|crispy|fried|grilled cheese|pockets?|stuffed|bbq|barbecued?|pulled|shredded|pot roast|(?:sandwich|ham|turkey|deviled) spread|jerky|melts?|filled|vegan|vegetarian|veggie|meatless|plant[- ]based|tofu|cookies?|ice cream)(?![a-z])/;
const KIT_WORD = /(?<![a-z])(?:lunch(?:eon)? (?:kits?|kitz|combinations?|packs?|makers?|trays?)|lunch ?ables|crackers?|cracker stackers?|snack(?:ing)? (?:kits?|trays?|packs?|plates?)|party trays?)(?![a-z])/;
const NOT_A_KIT = /(?<![a-z])(?:salad|spread|deviled|potted|sausages?|soup|(?:ham|turkey)[- ]flavou?red|eggs?|scrambl[a-z]*|jerky|decorating|vegan|vegetarian|meatless)(?![a-z])/;
const HAM = /(?<![a-z])hams?(?![a-z])/;
const SANDWICH_MEAT = /(?<![a-z])(?:turkey|hams?|roast(?:ed)? beef)(?![a-z])/;
/** Sandwiches named for being built on cold cuts. */
const CLUB = /(?<![a-z])(?:club (?:sandwich(?:es)?|subs?|wraps?|hoagies?)|italian(?: style)? (?:subs?|hoagies?|heroe?s?|sandwich(?:es)?|wraps?|sandwich wraps?)|deli(?: combo)? sandwich(?:es)?)(?![a-z])(?! (?:bread|roll|bun|loaf|thins?|cookie|cracker|spread|dressing|sauce))/;
const SANDWICH_WHY = "A ready-made sandwich like this is usually built with cold, sliced deli meat.";
const WITH_CHEESE = /(?<![a-z])(?:cheeses?|cheddar|swiss|provolone|colby|gouda|havarti|muenster|american|pepper ?jack|monterey)(?![a-z])/;

/**
 * Why a package is most likely sliced deli meat, or a sandwich or lunch kit made with it, from its name and ingredients.
 * CDC's list says "unheated deli meat, cold cuts", but the package says "Smoked Turkey Breast": three real ones came
 * back with no flags (30 December 2026). It only ever asks, because a name can't say whether the meat will be eaten cold.
 */
export function deliPackage(name: string, text: string): string | null {
  if (CLUB.test(name) && !OTHER_SANDWICH.test(name)) return SANDWICH_WHY;
  if (!SLICED_MEAT.test(name)) return null;
  if (KIT_WORD.test(name) && !NOT_A_KIT.test(name)) return "A lunch or snack kit with turkey, ham or chicken is usually packed with sliced deli meat.";
  if (SANDWICH_WORD.test(name)) return OTHER_SANDWICH.test(name) || !SANDWICH_MEAT.test(name.replace(/turkey bacon/g, " ")) ? null : SANDWICH_WHY;
  // Diced or cubed ham is the same ready-to-eat ham, cut smaller.
  if (OTHER_MEAT.test(name.replace(/(?<![a-z])(?:diced|cubed?|cubes|chunks?|strips?)(?![a-z])/g, (w) => (HAM.test(name) && !/turkey|chicken|beef/.test(name) ? "" : w))) || (RAW_CUT.test(name) && !COOKED_STYLE.test(name))) return null;
  const sliced = "Packaged turkey, ham, chicken breast or roast beef with a name like this is usually sliced deli meat.";
  if (HAM.test(name) || /beef/.test(name) || WITH_CHEESE.test(name)) return sliced;
  // Raw pieces are sold in the plural, thin-sliced ones too, so "Chicken breasts" needs more than a word like "seasoned".
  if (/breasts/.test(name)) return COOKED_STYLE.test(name) ? sliced : null;
  // A name of nothing but "Turkey breast" leaves it to what was added to the meat.
  return DELI_STYLE.test(name) || DELI_INGREDIENT.test(text) ? sliced : null;
}

/* ---------- Cheese ---------- */

/** Cheeses CDC lists as safer when they're made with pasteurized milk, and others its soft-cheese entry doesn't name. */
const NOT_ON_CDCS_LIST =
  /(?<![a-z])(?:feta|mozzarella|burrata|cottage cheese|cream cheese|string cheese|ricotta|mascarpone|halloumi|paneer|goat(?:'?s)?(?: milk)? cheese|chevre|parmesan|cheddar|swiss|gruyere|gouda|provolone|asiago|manchego|pecorino|romano|monterey jack|american cheese|hard cheese)(?![a-z])/;
const FRESH_BY_NAME = /(?<![a-z])(?:feta|mozzarella|burrata|cottage cheese|cream cheese|ricotta|mascarpone|halloumi|paneer|goat(?:'?s)?(?: milk)? cheese|chevre)(?![a-z])/;
const CHEESE = /(?<![a-z])cheeses?(?![a-z])/;
/** Words on a cheese nobody could name that leave a fresh, soft or blue one open. A yellow, hard, sliced or melted cheese isn't one. */
const COULD_BE_SOFT = /(?<![a-z])(?:crumbled|crumbly|crumbles|crumbs|white|soft|fresh|herbed|round|creamy|spread)(?![a-z])/;
const FIRM = /(?<![a-z])(?:hard|semi[- ]hard|firm|aged|melted|grated|shredded|shaved|yellow|orange|sauce|swiss)(?![a-z])/;

/** "named": a fresh cheese worth asking about the milk. "which": a cheese that could be on CDC's list. */
export function cheeseKind(food: string): "named" | "which" | null {
  // "Chicken or paneer" isn't a cheese anyone can ask about yet.
  if (/ or /.test(food)) return null;
  if (FRESH_BY_NAME.test(food)) return "named";
  // White slices on a sandwich are deli slices, unless they're called soft.
  if (/(?<![a-z])slices?d?(?![a-z])/.test(food) && !/soft|fresh|rind/.test(food)) return null;
  return CHEESE.test(food) && COULD_BE_SOFT.test(food) && !FIRM.test(food) ? "which" : null;
}

/* ---------- The reader's ties to a rule ---------- */

/**
 * never: the food's own name says it is something else, so the tie is dropped.
 * plainly: a sure sighting stays sure only when the name says so. Otherwise it is a question.
 */
const TIES: Record<string, { never?: (food: string) => boolean; plainly?: (food: string) => boolean }> = {
  queso_fresco: { never: (f) => NOT_ON_CDCS_LIST.test(f), plainly: (f) => /queso|requeson|panela/.test(f) },
  soft_cheese: { never: (f) => NOT_ON_CDCS_LIST.test(f) && !/blue|bleu|gorgonzola/.test(f), plainly: (f) => /blue|bleu|brie|camembert|gorgonzola|roquefort|stilton|rind|soft/.test(f) },
  raw_meat: { never: curedNotRaw, plainly: (f) => SAYS_RAW.test(f) || undercooked(f) === "plain" },
  melon: { never: (f) => /radish/.test(f) },
  sprouts: { never: (f) => /brussels?/.test(f) },
};

/** The reader's tie between a food it saw and a rule, held against the food's own name. Null when the name says otherwise. */
export function settleTie(s: Sighting, name: string): Sighting | null {
  const t = TIES[s.concept];
  if (!t || !name) return s;
  if (t.never?.(name)) return null;
  return s.sure && t.plainly && !t.plainly(name) ? { ...s, sure: false } : s;
}

/**
 * Whether a guess about the usual recipe says what the rule says. "Ground meat" isn't raw meat, and an egg the reader
 * itself calls baked isn't a raw one. The reader raised these, so letting one go hides nothing a person or a source said.
 */
export function guessFits(concept: string, name: string, why: string): boolean {
  if (concept === "raw_meat" || concept === "raw_fish")
    return /(?<![a-z])(?:raw|rare|pink|undercooked|medium|lightly|seared|tartare?|carpaccio|sashimi|sushi|ceviche|cured|half shell|cooked through|fully cooked|doneness)(?![a-z])/.test(name + " | " + why);
  // Only the reader's plain word that it isn't raw counts, and not where the same sentence calls the egg soft or runny.
  if (concept === "raw_egg") return !/(?:rather than|not|isn't|aren't) raw(?![a-z])/.test(why) || /runny|soft|lightly|undercooked|partly/.test(why);
  return true;
}

const DRINK = /(?<![a-z])(?:drinks?|cocktails?|mocktails?|glass|ice|beverage|liquid|liquor|juice|soda|cola|beer|ale|lager|cider|wine|champagne|prosecco|spritz|sangria|punch|margarita|martini|mule|sour|fizz|tonic|coffee)(?![a-z])/;
/**
 * The alcohol rule is about a drink. The labels behind it say nothing of wine cooked into food, so a guess about the
 * recipe counts only when a drink is what was photographed.
 */
export function dropCookedInAlcohol(foods: string[], usual: UsualFood[], likely: Hint[]): { usual: UsualFood[]; likely: Hint[] } {
  if (!foods.length || foods.some((f) => DRINK.test(f))) return { usual, likely };
  return {
    usual: usual.map((u) => (u.concept === "alcohol_xr" ? { ...u, concept: undefined } : u)),
    likely: likely.filter((h) => h.concept !== "alcohol_xr"),
  };
}

/* ---------- A creamy dressing on a leafy salad ---------- */

const LEAVES = /(?<![a-z])(?:lettuce|romaine|greens|arugula|rocket|spinach|kale|radicchio|endive|escarole|frisee|mesclun|watercress|little gem)(?![a-z])/;
const CREAMY_DRESSING = /(?<![a-z])(?:creamy|mayo(?:nnaise)?|aioli|caesar)(?![a-z])[a-z -]*(?<![a-z])(?:dressing|sauce|dip)(?![a-z])/;
/** Salads bound with mayonnaise. They have a card of their own, and a lettuce leaf under one doesn't make it a green salad. */
const BOUND_SALAD = /(?<![a-z])(?:macaroni|pasta|noodle|potato|egg|tuna|crab|lobster|seafood) salad(?![a-z])/;
/** Creamy for another reason, or said to have no egg. */
const CREAMY_WITHOUT_EGG = /vegan|egg[- ]?(?:free|less)|vinaigrette|yogh?urt|tzatziki|tahini|hummus|coconut|(?:pea|cashew )nut|sour cream/;
export const DRESSING_WHY = "Caesar dressing and homemade mayonnaise are often made with raw egg yolk. A photo can't show whether this one is.";

/**
 * The creamy dressing on a leafy salad, by the name it was given. A Caesar goes by its name, and a photo of one can look
 * like any green salad: the same photo was read three times as a butter lettuce salad (29 December 2026). Coleslaw,
 * potato salad, poke bowls and burgers aren't leafy salads, so a sauce on those isn't taken for this.
 */
export function saladDressing(dish: string, onPlate: string[], candidates: string[]): string | undefined {
  if (!/(?<![a-z])salad(?![a-z])/.test(dish) || BOUND_SALAD.test(dish) || ![dish, ...onPlate].some((f) => LEAVES.test(f))) return undefined;
  return candidates.find((f) => CREAMY_DRESSING.test(f) && !CREAMY_WITHOUT_EGG.test(f));
}

/* ---------- A drink or a slice that could be grapefruit ---------- */

const ANY_DRINK = /(?<![a-z])(?:drinks?|cocktails?|mocktails?|beverages?|liquid|juices?|sodas?|spritz(?:er)?|punch)(?![a-z])/;
/** A drink that says what it is. A color or a slice on the glass adds nothing to that. */
const NAMED_DRINK =
  /(?<![a-z])(?:orange juice|apple juice|tomato juice|cranberry|lemonades?|limeade|colas?|cokes?|root beer|beer|ale|lager|cider|wine|champagne|prosecco|sangria|mimosa|margarita|old fashioned|negroni|aperol|campari|bloody mary|tea|coffee|latte|milk|milkshakes?|shakes?|smoothies?|kombucha|water|strawberry|raspberry|cherry|watermelon|hibiscus|guava|pomegranate|beet|fruit punch)(?![a-z])/;
const PINKISH = /(?<![a-z])(?:pink|pinkish|coral|ruby|rosy|reddish|(?:peach|salmon)[- ]colou?red)(?![a-z])/;
const SLICE = "(?:slices?|wedges?|wheels?|rounds?|half|halves|segments?)";
const CITRUS_SLICE = new RegExp(`(?<![a-z])(?:citrus(?: fruit)? ${SLICE}|${SLICE} of citrus)(?![a-z])`);
const ORANGE_SLICE = new RegExp(`(?<![a-z])(?:orange ${SLICE}|${SLICE} of (?:blood )?orange)(?![a-z])`);
/** Lemon and lime don't look like it, and a mandarin has a rule of its own. */
const OTHER_CITRUS = /(?<![a-z])(?:lemons?|limes?|green|yellow|mandarins?|tangerines?|clementines?|satsumas?)(?![a-z])/;
export const GRAPEFRUIT_WHY = "A pink drink, or a slice of citrus on a glass, could be grapefruit. A photo can't tell them apart.";

/**
 * The thing on the table that could be grapefruit though nobody said so, or undefined. A salt-rimmed grapefruit cocktail
 * was read as a "drink with orange slice" and raised nothing (29 December 2026). Not every citrus counts: an orange slice
 * on a plate is one only until somebody settles it, and lemon and lime never are.
 */
export function couldBeGrapefruit<F extends { name: string; sure: boolean }>(dish: string, foods: F[], norm: (s: string) => string): F | undefined {
  const drinks = foods.filter((f) => ANY_DRINK.test(norm(f.name)));
  const dishSaysWhich = drinks.length === 1 && NAMED_DRINK.test(dish);
  return foods.find((f) => {
    const t = norm(f.name);
    if (ANY_DRINK.test(t)) return !dishSaysWhich && !NAMED_DRINK.test(t) && (PINKISH.test(t) || (!OTHER_CITRUS.test(t) && (CITRUS_SLICE.test(t) || ORANGE_SLICE.test(t))));
    if (NAMED_DRINK.test(t) || OTHER_CITRUS.test(t)) return false;
    return CITRUS_SLICE.test(t) || (!f.sure && ORANGE_SLICE.test(t));
  });
}

/* ---------- A dish made with another meat ---------- */

/** The meat, fish or stand-in a dish is built on. Bacon, ham and sausage aren't here: they are as often added on top. */
const MAINS: RegExp[] = [
  /(?<![a-z])(?:beef|steaks?|brisket|veal)(?![a-z])/,
  /(?<![a-z])(?:pork|carnitas)(?![a-z])/,
  /(?<![a-z])chicken(?![a-z])/,
  /(?<![a-z])turkey(?![a-z])/,
  /(?<![a-z])(?:lamb|goat)(?![a-z])/,
  /(?<![a-z])(?:duck|venison|bison)(?![a-z])/,
  /(?<![a-z])(?:fish|whitefish|salmon|tuna|cod|tilapia|halibut|trout|herring|mackerel|eel|snapper|sea ?bass|branzino|mahi|haddock|pollock|catfish|swordfish|flounder|sole|monkfish|yellowtail)(?![a-z])/,
  /(?<![a-z])(?:shrimps?|prawns?|crab|crawfish|crayfish|langoustines?|lobster|clams?|mussels?|oysters?|scallops?|squid|calamari|octopus|seafood|shellfish)(?![a-z])/,
  /tofu|tempeh|seitan|falafel|veggie|vegetarian|vegan|plant[- ]based|meatless|meat[- ]free|jackfruit|portobello|(?:beans?|lentil|chickpea|vegetable|mushroom) (?:patt(?:y|ies)|burgers?)/,
];
const IN_A_SAUCE = /[a-z]+ (?:sauce|gravy|broth|stock|seasoning)(?![a-z])/g;

/**
 * Whether the rest of a dish's name builds it on a meat that the recipe doesn't use: a burger "with grilled chicken
 * patty" beside a recipe made with ground beef. A recipe with no meat in it has nothing to swap, so meat is only added.
 */
export function swapsMeat(rest: string, recipe: string[]): boolean {
  const said = withoutNamesakes(rest).replace(IN_A_SAUCE, " ");
  const named = MAINS.filter((k) => k.test(said));
  const meats = recipe.map(withoutNamesakes).filter((f) => (MEAT.test(f) || FISH.test(f)) && !NOT_ANIMAL.test(f));
  return named.length > 0 && meats.length > 0 && !meats.some((f) => named.some((k) => k.test(f)));
}

/* ---------- A plate with nothing left on it ---------- */

/** What is left once the food is gone, in the reader's own words. "Crumb cake", "bread crumbs" over a dish and "pan drippings" are food. */
const LEFTOVER = /(?<![a-z])(?:residue|crumbs|traces?|smears?|scraps|dregs|drips?|stains?|remnants?)(?![a-z])/;

/**
 * An empty plate the reader still described: something on it is named as residue, crumbs or a smear, and nothing else
 * on it is a food the reader was sure of. Seven empty plates out of 32 came back with a dish name guessed from what was
 * left, and one of them with a question about raw egg (29 December 2026).
 */
export function onlyLeftovers(foods: { name: string; sure: boolean }[]): boolean {
  const left = (f: { name: string }) => LEFTOVER.test(f.name);
  return foods.some(left) && foods.every((f) => left(f) || !f.sure);
}

/* ---------- A filling nobody can see ---------- */

const CLOSED = /(?<![a-z])(?:sandwich(?:es)?|subs?|hoagie|hero|grinder|panini|wraps?|burritos?|baguette|banh mi|torta|pita pocket|calzone)(?![a-z])/;
const FILLING = /peanut|jelly|(?<![a-z])jam(?![a-z])|cheese|hummus|falafel|avocado|tofu|beans?(?![a-z])|mushroom|eggplant|tempeh|nutella|banana/;
/** True when the plate is a closed sandwich or wrap and not one food that could fill it was seen. */
export const hidesFilling = (dish: string, foods: string[]) =>
  CLOSED.test(dish) && !foods.some((f) => MEAT.test(f) || FISH.test(f) || EGG.test(f) || FILLING.test(f) || /salami|pepperoni|prosciutto|pastrami|pate|deli/.test(f));
