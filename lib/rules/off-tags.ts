/*
 * Open Food Facts files each product under categories and labels. A few of those say something the food-safety
 * rules care about even when the name and the ingredient list don't: "Smoked fishes", "Unpasteurised cheeses".
 *
 * Volunteers add these tags, so they are used in one direction only. A tag can raise a flag. A missing tag
 * never clears one, and never makes a product look checked.
 *
 * The ids come from the names in Open Food Facts' own taxonomy files (taxonomies/food/categories.txt and
 * taxonomies/labels.txt in its server repository). An id that turns out to be wrong simply never matches.
 */

export interface Tagged {
  /** The id of the rule the tag points at. */
  concept: string;
  /** The category or label as Open Food Facts names it, for the flag card. */
  name: string;
}

/** tag id -> [rule id, the tag's name]. Kept to tags that mean the same thing as the rule, not a wider family. */
export const OFF_TAG_RULES: Record<string, [string, string]> = {
  // Unpasteurized milk, cheese or juice
  "en:unpasteurised-products": ["unpasteurized", "Unpasteurised products"],
  "en:unpasteurised-cheeses": ["unpasteurized", "Unpasteurised cheeses"],
  "en:raw-milks": ["unpasteurized", "Raw milks"],
  "en:unpasteurized": ["unpasteurized", "Unpasteurized"],
  // Refrigerated smoked fish
  "en:smoked-fishes": ["smoked_fish", "Smoked fishes"],
  "en:smoked-salmons": ["smoked_fish", "Smoked salmons"],
  "en:smoked-trouts": ["smoked_fish", "Smoked trouts"],
  "en:smoked-mackerels": ["smoked_fish", "Smoked mackerels"],
  "en:smoked-herrings": ["smoked_fish", "Smoked herrings"],
  "en:smoked-haddock": ["smoked_fish", "Smoked haddock"],
  "en:smoked-eel": ["smoked_fish", "Smoked eel"],
  // Raw sprouts. Canned and dried sprouts, bamboo shoots and Brussels sprouts are left out on purpose.
  "en:fresh-sprouts": ["sprouts", "Fresh sprouts"],
  "en:alfalfa-sprouts": ["sprouts", "Alfalfa sprouts"],
  "en:fresh-alfalfa-sprouts": ["sprouts", "Fresh alfalfa sprouts"],
  "en:fresh-legume-sprouts": ["sprouts", "Fresh legume sprouts"],
  "en:fresh-mung-bean-sprouts": ["sprouts", "Fresh mung bean sprouts"],
  "en:fresh-vegetables-sprouts": ["sprouts", "Fresh vegetables sprouts"],
  // Pâté or meat spread
  "en:pate": ["pate", "Pâté"],
  "en:liver-pates": ["pate", "Liver pâtés"],
  "en:foies-gras-pates": ["pate", "Foies gras pâtés"],
  "en:meat-spreads": ["pate", "Meat spreads"],
  "en:potted-meats": ["pate", "Potted meats"],
  // Deli meat, cold cuts or hot dogs. The wider "Prepared meats" family also holds raw sausage and bacon, so it is not used.
  "en:hams": ["deli_meat", "Hams"],
  "en:white-hams": ["deli_meat", "White hams"],
  // Sliced turkey and chicken breast, and sandwiches built with cold cuts, are filed under names of their own.
  "en:poultry-hams": ["deli_meat", "Poultry hams"],
  "en:cooked-turkey-breast-slices": ["deli_meat", "Cooked turkey breast slices"],
  "en:cooked-chicken-breast-slices": ["deli_meat", "Cooked chicken breast slices"],
  "en:sandwiches-filled-with-cold-cuts": ["deli_meat", "Sandwiches filled with cold cuts"],
  "en:frankfurter-sausages": ["deli_meat", "Frankfurter sausages"],
  "en:bologna-type-sausages": ["deli_meat", "Bologna-type sausages"],
  "en:mortadella": ["deli_meat", "Mortadella"],
  "en:salami": ["deli_meat", "Salami"],
  "en:pepperoni": ["deli_meat", "Pepperoni"],
  // Soft or blue-veined cheese: the kinds the rule names
  "en:camemberts": ["soft_cheese", "Camemberts"],
  "en:bries": ["soft_cheese", "Bries"],
  "en:blue-veined-cheeses": ["soft_cheese", "Blue-veined cheeses"],
  "en:roquefort-cheeses": ["soft_cheese", "Roquefort cheeses"],
  "en:gorgonzolas": ["soft_cheese", "Gorgonzolas"],
  // Premade deli salad
  "en:coleslaw": ["deli_salad", "Coleslaw"],
  "en:potato-salads": ["deli_salad", "Potato salads"],
  "en:tuna-salads": ["deli_salad", "Tuna salads"],
  "en:chicken-salads": ["deli_salad", "Chicken salads"],
  "en:egg-salads": ["deli_salad", "Egg salads"],
  // Raw fish and raw meat. Sushi is left out: its category also holds rolls with no raw fish.
  "en:salmon-tartares": ["raw_fish", "Salmon tartares"],
  "en:salmon-carpaccio": ["raw_fish", "Salmon carpaccio"],
  "en:meat-tartares": ["raw_meat", "Meat tartares"],
  "en:beef-tartares": ["raw_meat", "Beef tartares"],
  "en:beef-carpaccio": ["raw_meat", "Beef carpaccio"],
};

/** The rules a product's tags point at: one hit per rule, in the order the tags came. Anything unknown is ignored. */
export function tagHits(tags: unknown): Tagged[] {
  if (!Array.isArray(tags)) return [];
  const out: Tagged[] = [];
  for (const t of tags) {
    const hit = typeof t === "string" ? OFF_TAG_RULES[t] : undefined;
    if (hit && !out.some((x) => x.concept === hit[0])) out.push({ concept: hit[0], name: hit[1] });
  }
  return out;
}
