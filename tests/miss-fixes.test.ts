/* Fixes for what the miss test (tests/miss) found the app missing or flagging wrongly. Each case is a real label or menu line from that set. */
import { expect, test } from "vitest";
import { activeRules, checkItem } from "@/lib/rules/engine";
import type { MedId, Mode, Profile } from "@/lib/rules/types";

const all: Profile = { meds: ["tac", "tacxr", "cyc", "sir", "evr", "myc"] as MedId[], team: "" };
const ids = (name: string, text = "", mode: Mode = "menu") =>
  checkItem({ name, text }, activeRules(all), all, mode).flags.map((f) => f.rule.sameAs || f.rule.id);
const label = (name: string, text: string) => ids(name, text, "product");

test("smoked fish named with its species in the middle", () => {
  expect(label("SMOKED RAINBOW TROUT, SMOKED", "RAINBOW TROUT (ONCORHYNCHUS MYKISS), SALT, SMOKE FROM BEECHWOOD.")).toContain("smoked_fish");
  for (const n of ["Smoked steelhead", "Smoked sockeye salmon", "Smoked Atlantic salmon", "Smoked arctic char", "Finnan haddie"]) expect(label(n, ""), n).toContain("smoked_fish");
});

test("shaved deli meat by the name it is sold under", () => {
  expect(label("DELI SHAVED TURKEY", "TURKEY, MECHANICALLY SEPARATED TURKEY, WATER, SALT")).toContain("deli_meat");
  expect(ids("Shaved ham and swiss")).toContain("deli_meat");
});

test("franks and wieners are hot dogs, and the hot sauce and the schnitzel are not", () => {
  expect(label("BEEF FRANKS", "BEEF, WATER, SALT, FLAVORINGS, SODIUM PHOSPHATE, PAPRIKA, SPICES, SODIUM ERYTHORBATE, SODIUM NITRITE.")).toContain("deli_meat");
  expect(ids("Franks and beans")).toContain("deli_meat");
  expect(label("Beef wieners", "beef, water, salt")).toContain("deli_meat");
  expect(ids("Buffalo cauliflower", "Frank's RedHot, ranch")).not.toContain("deli_meat");
  expect(ids("Wings", "tossed in Franks RedHot")).not.toContain("deli_meat");
  expect(ids("Wiener schnitzel", "veal cutlet, lemon")).not.toContain("deli_meat");
  expect(ids("Frank's famous chili")).not.toContain("deli_meat");
});

test("a mandarin is a mandarin orange, but a Mandarin restaurant or Mandarin chicken is not", () => {
  expect(ids("TOKYO TRYST", "Toki Japanese Whisky, curaçao, mandarin shrub, lemon, soda")).toContain("clementine");
  expect(ids("Spinach salad", "mandarins, almonds, poppyseed dressing")).toContain("clementine");
  expect(ids("Mandarin chicken", "crispy chicken, sweet orange sauce")).not.toContain("clementine");
  expect(ids("Mandarin House special fried rice")).not.toContain("clementine");
  expect(ids("Mandarin-style beef")).not.toContain("clementine");
});

test("egg white shaken into a drink is raw, with or without spirits", () => {
  expect(ids("LUCKY CLOVER", "Damrak 0.0, Fluère Bitter, raspberry, lemon, egg white")).toContain("raw_egg");
  expect(ids("Whiskey sour", "bourbon, lemon, simple syrup, egg white")).toContain("raw_egg");
  // Egg whites cooked into a breakfast dish stay unflagged.
  expect(ids("Egg white omelette", "egg whites, spinach, tomato")).not.toContain("raw_egg");
});

test("sea urchin is usually served raw, and so is quail egg on sushi", () => {
  expect(ids("UNI", "Sea Urchin, Ikura, Quail Egg, Shiso")).toEqual(expect.arrayContaining(["raw_fish", "raw_egg"]));
  expect(ids("HOKKAIDO DON", "Salmon belly, squid, ebi, uni, bonito-soy sauce")).toContain("raw_fish");
  expect(ids("Uni pasta", "sea urchin butter, chili, linguine")).not.toContain("raw_fish");
  expect(ids("Fried quail eggs", "chili salt")).not.toContain("raw_egg");
});

test("a vinaigrette made with wine vinegar is not a drink", () => {
  expect(ids("52ND STREET SALAD", "Shrimp, bacon, string beans, roasted red peppers. onions, tomato, red wine vinaigrette")).not.toContain("alcohol_xr");
  expect(ids("House salad", "greens, champagne dressing")).not.toContain("alcohol_xr");
  expect(ids("Glass of red wine")).toContain("alcohol_xr");
});

test("melon is guessed only when the menu does not say which fruit is in the bowl", () => {
  expect(ids("MORNING FRUIT BOWL", "grapefruit, orange, sliced banana, & strawberries")).not.toContain("melon");
  expect(ids("Fruit cup", "seasonal fruit")).toContain("melon");
  expect(ids("Fruit plate", "cantaloupe, grapes, berries")).toContain("melon");
});

test("a pepper or onion marmalade is not Seville orange", () => {
  expect(ids("ONE GREAT BURGER", "aged cheddar, bacon, pickled green tomatoes, sautéed onions, jalapeño marmalade, house cut French fries")).not.toContain("seville");
  expect(ids("Cheese plate", "fig marmalade, crackers")).not.toContain("seville");
  expect(ids("Toast and marmalade")).toContain("seville");
  expect(ids("Scone", "orange marmalade, clotted cream")).toContain("seville");
});

/* Half B. These were fixed only after half B had been scored once with half A's fixes in place. */

test("green tea extract named by its marker compounds", () => {
  expect(label("Multivitamin powder", "Grape (Polyphenols), Green Tea (Catechins, EGCG, Polyphenols), Bilberry")).toContain("herbal");
  expect(label("Antioxidant blend", "Epigallocatechin gallate 200 mg")).toContain("herbal");
});

test("dried sprout powders and alfalfa leaf are not raw sprouts", () => {
  expect(label("Greens powder", "Alfalfa sprouts powder, Broccoli sprouts pdr., Kale sprouts powder, Alfalfa leaf")).not.toContain("sprouts");
  expect(label("Broccoli sprout extract", "sulforaphane")).not.toContain("sprouts");
  expect(ids("Turkey club", "alfalfa sprouts, tomato")).toContain("sprouts");
  expect(ids("Salad", "alfalfa, carrot")).toContain("sprouts");
});

test("littleneck and cherrystone clams are usually served raw, unless cooked", () => {
  expect(ids("LITTLENECK CLAMS", "½ dozen")).toContain("raw_fish");
  expect(ids("Cherrystones on ice")).toContain("raw_fish");
  expect(ids("Steamed littleneck clams", "white wine, garlic")).not.toContain("raw_fish");
  expect(ids("BAKED CLAMS CASINO")).not.toContain("raw_fish");
});

test("hotate is scallop served as sashimi", () => {
  expect(ids("HOTATE", "Diver Scallop, Ikura, Cucumber, Yuzu")).toContain("raw_fish");
  expect(ids("Grilled hotate", "butter, soy")).not.toContain("raw_fish");
});

test("a fish roll with another word between is still a raw-fish roll", () => {
  expect(ids("SALMON AVOCADO ROLL")).toContain("raw_fish");
  expect(ids("YELLOWTAIL SCALLION ROLL")).toContain("raw_fish");
});

test("a Clover Club is a cocktail, not a club sandwich, and the frozen one has no egg white", () => {
  expect(ids("CLOVER CLUB", "Gin, raspberry, dry vermouth, lemon, egg white")).not.toContain("deli_meat");
  expect(ids("FROZEN CLOVER CLUB", "Fords gin, raspberry, dry vermouth, lemon")).not.toContain("raw_egg");
  expect(ids("FROZEN CLOVER CLUB", "Fords gin, raspberry, dry vermouth, lemon")).not.toContain("deli_meat");
  expect(ids("Turkey club")).toContain("deli_meat");
  expect(ids("Clover Club", "gin, raspberry, lemon")).toContain("raw_egg");
});

test("sake on a sushi menu is salmon", () => {
  expect(ids("SAKE IKURA DON", "Salmon sashimi, salmon roe, shiso leaf, furikake, nori")).not.toContain("alcohol_xr");
  expect(ids("Sake nigiri")).not.toContain("alcohol_xr");
  expect(ids("Hot sake")).toContain("alcohol_xr");
  expect(ids("Sake flight", "three junmai pours")).toContain("alcohol_xr");
});

test("bitter melon and winter melon are cooked vegetables, not cut melon", () => {
  expect(ids("Bhaji", "Available options: baingan alu, mushroom, saag, french-cut green beans, karela alu (bitter melon & potato).")).not.toContain("melon");
  expect(ids("Winter melon soup")).not.toContain("melon");
  expect(ids("Melon and prosciutto")).toContain("melon");
});

/* Fresh set C. Fixed only after set C had been scored once, untouched. */

test("corned beef is a deli meat, and corned beef hash is cooked", () => {
  expect(ids("Corned Beef", "Just like they do in the city, thinly sliced and piled high on rye.")).toContain("deli_meat");
  expect(ids("Corned beef hash", "two eggs")).not.toContain("deli_meat");
});

test("a grilled or minced chicken salad is a plate, not a premade deli salad", () => {
  expect(ids("Larb Kai", "thai minced chicken salad with lime juice, scallions, roasted crushed jasmine rice served on bed of lettuce")).not.toContain("deli_salad");
  expect(ids("Grilled chicken salad", "romaine, tomato, balsamic")).not.toContain("deli_salad");
  expect(ids("Chicken salad sandwich")).toContain("deli_salad");
  expect(ids("Scoop of tuna salad")).toContain("deli_salad");
});

// Not from the miss test set. Found on 28 December 2026 while running a pasted recipe through the rules.
test("a raw-milk cheese is caught when it is named by its animal or its kind", () => {
  const rules = activeRules({ meds: [], team: "" });
  const hit = (name: string, mode: "menu" | "product" | "meal" = "menu") => checkItem({ name, text: "" }, rules, { meds: [], team: "" }, mode).flags.some((f) => f.rule.id === "unpasteurized" && f.rule.action === "avoid");
  for (const food of ["Raw goat cheese", "raw goat's cheese", "raw goats milk cheese", "Raw sheep cheese", "raw cow cheese", "Raw Cheddar", "Raw Sharp Cheddar Cheese", "raw extra sharp cheddar", "raw aged cheddar", "raw gouda", "raw feta", "raw monterey jack", "raw swiss cheese", "raw blue cheese", "raw gruyere", "raw parmesan"]) {
    expect(hit(food), food).toBe(true);
    expect(hit(food, "product"), food).toBe(true);
  }
  // Raw goes with something else here, or there is no milk in it.
  for (const food of ["raw kale, goat cheese", "raw onion and feta", "raw cashew cheese", "raw vegan cheese", "raw swiss chard", "raw jackfruit", "raw spinach with cheddar", "goat cheese", "sharp cheddar"]) expect(hit(food), food).toBe(false);
});

test("oyster mushrooms, oyster sauce and oyster crackers aren't raw oysters", () => {
  for (const dish of ["Oyster Mushroom Tacos", "Beef with Oyster Sauce", "King oyster mushrooms, garlic", "Clam dip with oyster crackers"]) expect(ids(dish), dish).not.toContain("raw_fish");
  for (const dish of ["Oysters", "Half Dozen Oysters", "Oyster shooter", "Oysters with mushrooms"]) expect(ids(dish), dish).toContain("raw_fish");
});
