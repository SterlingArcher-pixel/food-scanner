import { describe, expect, test } from "vitest";
import { normalizeScan, type ScanResult } from "@/lib/claude";
import { mealBlindSpots, mealDishName, mealFoodNames, mealItem, mealReduce, scanToMeal } from "@/lib/meal";
import { activeRules, builtInConcepts, checkItem } from "@/lib/rules/engine";
import type { Profile } from "@/lib/rules/types";

/*
 * What 250 openly licensed food photos turned up on 28 December 2026. Each case is what the photo reader really answered
 * for one of them, cut down to the foods that matter. The photos themselves are not kept.
 */
const ids = builtInConcepts().map((c) => c.id);
const nobody: Profile = { meds: [], team: "" };
type Food = [food: string, sure: boolean, concept?: string];
type Usual = { food: string; often: "usually" | "sometimes"; when?: string; concept?: string; why?: string };

/** A plate the way it reaches the screen: read, tidied, confirmed by the person, then checked. */
function plate(name: string, foods: Food[], usual: Usual[] = [], p: Profile = nobody) {
  const scan = normalizeScan({ kind: "meal", name, sure: true, foods: foods.map(([food, sure, concept]) => ({ food, sure, concept: concept || "" })), usual }, ids) as Extract<ScanResult, { kind: "meal" }>;
  const meal = mealReduce(scanToMeal(scan).meal, { type: "yes" });
  const rules = activeRules(p);
  const r = checkItem(mealItem(meal)!, rules, p, "meal");
  const lines = mealBlindSpots(rules, r.flags, mealFoodNames(meal), meal.foods.filter((f) => !f.sure).map((f) => f.name), mealDishName(meal));
  return { flags: r.flags.map((f) => `${f.rule.id} ${f.level} ${f.evidence}`), find: (id: string) => r.flags.find((f) => f.rule.id === id), lines };
}
const menu = (name: string, text = "") => checkItem({ name, text }, activeRules(nobody), nobody, "menu").flags.map((f) => f.rule.id);

describe("a cheese CDC names as a safer choice is never called queso fresco", () => {
  test.each([
    ["Tomato salad with feta and olives", "feta cheese cubes"],
    ["Caprese salad with tomato, mozzarella and basil", "mozzarella cheese"],
    ["Fried egg plate", "cottage cheese"],
    ["Bagel plate", "cream cheese"],
  ])("%s", (name, cheese) => {
    const r = plate(name, [[cheese, true, "queso_fresco"], ["tomato", true]]);
    expect(r.flags).toEqual([]);
    expect(r.lines).toContain(`Whether this is made with pasteurized milk: ${cheese}. Safer: the pasteurized version.`);
  });
  test("the soft and blue cheese rule doesn't take them either", () => {
    expect(plate("Bagel plate", [["cream cheese", false, "soft_cheese"]]).flags).toEqual([]);
    expect(plate("Cheese plate for one", [["blue-veined cheese", true, "soft_cheese"]]).flags).toContain("soft_cheese check seen");
  });
  test("a cheese that is named as queso fresco still says Avoid", () => {
    expect(plate("Bean tostadas", [["queso fresco", true, "queso_fresco"]]).flags).toEqual(["queso_fresco avoid seen"]);
  });
  test("a white cheese nobody can name is a question, even when the reader sounds sure", () => {
    expect(plate("Bean tostadas", [["crumbled white cheese", true, "queso_fresco"]]).flags).toEqual(["queso_fresco ask unsure"]);
  });
});

describe("a cheese the reader ties to no rule is still asked about by name", () => {
  const which = (c: string) => `Which cheese this is: ${c}. Queso fresco is a riskier choice even when it's pasteurized, and so is a soft or blue cheese made from raw milk.`;
  test.each([
    ["Greek salad", "crumbled white cheese", true],
    ["Grilled beef burger with chips", "crumbled herbed cheese", false],
    ["Warm salad with spinach and grapes", "pan-fried round cheese", false],
  ] as const)("%s", (name, cheese, sure) => {
    const r = plate(name, [[cheese, sure], ["tomato", true]]);
    expect(r.lines).toContain(which(cheese));
    expect(r.lines).not.toContain("Whether cheese, milk or juice is pasteurized.");
  });
  test("a hard or melted cheese isn't named, and the general line stays", () => {
    const r = plate("Chef salad", [["yellow cheese slices", true], ["grated hard cheese", false], ["melted cheese", true]]);
    expect(r.lines.join(" ")).not.toMatch(/Which cheese|made with pasteurized milk/);
    expect(r.lines).toContain("Whether cheese, milk or juice is pasteurized.");
  });
  test("white deli slices and a food that may not be cheese aren't asked about", () => {
    for (const c of ["white cheese slice", "chicken or paneer", "white pieces, chicken or cheese"]) expect(plate("Ham sub", [[c, false], ["sliced ham", true]]).lines.join(" ")).not.toMatch(/Which cheese|made with pasteurized milk/);
  });
  test("a cheese that already has a card isn't asked about twice", () => {
    expect(plate("Arugula salad with walnuts and blue cheese", [["blue cheese crumbles", true, "soft_cheese"]]).lines.join(" ")).not.toContain("Which cheese");
    expect(plate("Bean tostadas", [["crumbled white cheese", false, "queso_fresco"]]).lines.join(" ")).not.toContain("Which cheese");
  });
});

describe("meat the reader calls pink, rare or raw is flagged whether or not it was tied to the rule", () => {
  test.each([
    ["Beef noodle soup", "rare beef slices"],
    ["Beef patty with lettuce", "pink-centered beef patty"],
    ["Chicken plate", "chicken breast, pink inside"],
  ])("%s: said plainly, or a meat that has to be cooked past pink", (name, food) => expect(plate(name, [[food, true]]).flags).toEqual(["raw_meat avoid seen"]));
  test.each([
    ["Sliced steak with rice and broccoli", "sliced steak, pink inside"],
    ["Steak with roast potatoes", "seasoned beef steak with pink center"],
    ["Lamb plate", "lamb chops, pink center"],
  ])("%s: a whole cut can be pink at 145°F, so it is a question", (name, food) => {
    expect(plate(name, [[food, true]]).flags).toEqual(["raw_meat ask unsure"]);
    expect(plate(name, [[food, true, "raw_meat"]]).flags).toEqual(["raw_meat ask unsure"]);
  });
  test("the pink one is named when another meat was tied to the rule", () => {
    const f = plate("Grilled beef burger", [["grilled ground beef patty", true, "raw_meat"], ["pink-centered beef", false]]).find("raw_meat");
    expect(f?.matched).toBe("pink-centered beef");
    expect(f?.level).toBe("ask");
  });
  test("one it isn't sure of is a question that names what it saw, with the recipe's reason beside it", () => {
    const f = plate("Bacon cheeseburger", [["pink ground meat patty", false, "raw_meat"]]).find("raw_meat");
    expect(f?.level).toBe("ask");
    expect(f?.matched).toBe("pink ground meat patty");
    expect(f?.inferWhy).toContain("cooked to medium");
  });
  test("a raw sausage is still raw meat", () => {
    expect(plate("Grill plate", [["raw pork sausage", true, "raw_meat"]]).flags).toEqual(["raw_meat avoid seen"]);
    expect(plate("Grill plate", [["raw pork sausage", true]]).flags).toEqual(["raw_meat avoid seen"]);
  });
  test("a patty with nothing raw in its name is a question, not an Avoid", () => {
    expect(plate("Beef patty plate", [["grilled ground beef patty", true, "raw_meat"]]).flags).toEqual(["raw_meat ask unsure"]);
  });
  test.each(["pink cured ham slices", "corned beef, pink", "pink peppercorn beef sauce", "beef sausage, pink", "salmon, pink center", "chicken with raw onion", "beef and raw red onion"])("%s is not raw meat", (food) => {
    expect(plate("Lunch plate", [[food, true]]).find("raw_meat")).toBeUndefined();
  });
});

describe("words that only look like a rule's words", () => {
  test("watermelon radish is a radish", () => {
    expect(plate("Tuna salad bowl", [["watermelon radish slices", true]]).find("melon")).toBeUndefined();
    expect(plate("Fruit plate", [["watermelon slices", true]]).find("melon")).toBeDefined();
  });
  test("pepper specks are not speck, the cured ham", () => {
    expect(plate("Poached egg on toast", [["black pepper specks", true]]).find("deli_meat")).toBeUndefined();
    expect(plate("Breaded cutlet with creamy sauce", [["creamy white sauce with dark specks", false]]).find("deli_meat")).toBeUndefined();
    expect(menu("Pizza", "mozzarella, arugula, speck")).toContain("deli_meat");
  });
  test("a grapefruit salad is not a fruit salad", () => {
    expect(menu("Grapefruit salad with almonds")).not.toContain("melon");
    expect(menu("Shaved Brussels sprout and grapefruit salad")).not.toContain("melon");
    expect(menu("Passion fruit bowl")).not.toContain("melon");
    expect(menu("Fruit salad")).toContain("melon");
  });
  test("a chicken or fish burger isn't cooked to medium", () => {
    for (const n of ["Fried chicken burger", "Turkey burger", "Crispy fish burger", "Salmon burger", "Chicken sliders"]) expect(menu(n)).not.toContain("raw_meat");
    for (const n of ["Cheeseburger", "Bacon burger", "Lamb burger", "Beef sliders", "Burger with chicken wings"]) expect(menu(n)).toContain("raw_meat");
  });
});

describe("a rule the reader hangs on the wrong food is let go", () => {
  test("a wrong tie doesn't hide a right one", () => {
    const r = plate("Salad plate", [["feta cheese", true, "queso_fresco"], ["crumbled white cheese", false, "queso_fresco"]]);
    expect(r.flags).toEqual(["queso_fresco ask unsure"]);
    expect(r.lines.join(" ")).toContain("pasteurized milk: feta cheese");
  });
});

describe("a guess about the recipe has to say what the rule says", () => {
  test("ground meat that is only the usual filling isn't raw meat", () => {
    const r = plate("Stuffed cabbage rolls", [["stuffed cabbage roll", true]], [{ food: "ground meat", often: "usually", when: "before", concept: "raw_meat", why: "Ground meat is the usual filling, though it may not be visible." }]);
    expect(r.find("raw_meat")).toBeUndefined();
  });
  test("an egg the reader itself calls baked isn't a raw egg question", () => {
    const r = plate("Eggplant and custard pie", [["eggplant layer", true]], [{ food: "eggs", often: "usually", when: "before", concept: "raw_egg", why: "Eggs bind the custard topping, so it is baked rather than raw." }]);
    expect(r.find("raw_egg")).toBeUndefined();
    expect(r.lines).toContain("Raw egg in a dressing, sauce or dessert.");
  });
  test.each(["Baked eggs are often left runny.", "The yolk is often not cooked through.", "Not raw, but the yolk is soft.", "Mousse is set with eggs."])("a raw egg guess stands when the reason is: %s", (why) => {
    expect(plate("House brunch plate", [["tomato sauce", true]], [{ food: "eggs", often: "usually", when: "before", concept: "raw_egg", why }]).find("raw_egg")?.level).toBe("ask");
  });
  test("wine cooked into a plate of food isn't a drink, and wine in a glass is", () => {
    const xr: Profile = { meds: ["tacxr"], team: "" };
    const wine: Usual[] = [{ food: "white wine", often: "usually", when: "before", concept: "alcohol_xr", why: "Wine is an alcoholic drink." }];
    expect(plate("Mussels in tomato broth", [["mussels", true]], wine, xr).find("alcohol_xr")).toBeUndefined();
    expect(plate("Pale drink with ice", [["pale yellow drink", false]], [{ ...wine[0], food: "gin" }], xr).find("alcohol_xr")).toBeDefined();
  });
});

describe("what a photo can't show, named", () => {
  test("a closed sandwich or wrap hides its filling", () => {
    const line = "What is inside the bread or wrap, such as cold deli meat or pâté. Open it and take a second photo, or add the filling above.";
    expect(plate("Vegetable sandwich on crusty roll", [["crusty bread roll", true], ["green lettuce", true]]).lines).toContain(line);
    expect(plate("Wrap with french fries", [["flour tortilla wrap", true], ["filling inside wrap", false]]).lines).toContain(line);
  });
  test("a filling that was seen needs no such line", () => {
    for (const [n, f] of [["Peanut butter and jelly sandwich", "peanut butter"], ["Grilled cheese sandwich", "melted cheese"], ["Chicken sandwich", "grilled chicken"], ["Ham sandwich", "sliced ham"]]) {
      expect(plate(n, [["white bread", true], [f, true]]).lines.join(" ")).not.toContain("What is inside");
    }
  });
  test("more kinds of fish are asked about by name", () => {
    expect(plate("Herring plate", [["pickled herring fillets", true]]).lines.join(" ")).toContain("Whether this is cooked through: pickled herring fillets.");
  });
});
