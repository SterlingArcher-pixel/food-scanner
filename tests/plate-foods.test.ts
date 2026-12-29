import { expect, test } from "vitest";
import { normalizeScan, scanPrompt } from "@/lib/claude";
import { mealBlindSpots, mealFoodNames, mealItem, mealReduce, mealSecond, scanToMeal } from "@/lib/meal";
import { activeRules, builtInConcepts, checkItem } from "@/lib/rules/engine";
import type { Profile } from "@/lib/rules/types";

const nobody: Profile = { meds: [], team: "" };
const ids = builtInConcepts().map((c) => c.id);
const scan = (reply: object) => {
  const s = normalizeScan({ kind: "meal", ...reply }, ids);
  if (s.kind !== "meal") throw new Error("not a meal");
  return s;
};
const check = (item: Parameters<typeof checkItem>[0], p: Profile = nobody) => checkItem(item, activeRules(p), p, "meal");

// The plate that started this: egg and onion were read, and the ground meat mixed through them wasn't mentioned.
const scramble = {
  foods: [
    { food: "egg", sure: true, concept: "" },
    { food: "onion", sure: true, concept: "" },
    { food: "ground meat", sure: false, concept: "" },
  ],
  name: "Scrambled eggs with onions",
  sure: true,
  usual: [{ food: "black pepper", often: "usually", when: "cooked", concept: "", why: "" }],
};

test("the reader is told to list every food it sees before it names the dish, small mixed-in pieces included", () => {
  const p = scanPrompt(builtInConcepts());
  const meal = p.slice(p.indexOf('{"kind":"meal"'));
  expect(meal.indexOf('"foods"')).toBeGreaterThan(0);
  expect(meal.indexOf('"foods"')).toBeLessThan(meal.indexOf('"name"'));
  expect(p).toMatch(/every different food you can see/);
  expect(p).toMatch(/mixed through/);
  expect(p).toMatch(/ground meat/);
  // The photo that exposed this is how the change gets judged, so its own answer isn't handed to the reader.
  expect(p).not.toMatch(/scrambl/i);
});

test("a meal keeps every food that was seen, on the rule list or not", () => {
  const s = scan(scramble);
  expect(s.foods).toEqual([
    { name: "egg", sure: true },
    { name: "onion", sure: true },
    { name: "ground meat", sure: false },
  ]);
  expect(s.usual).toEqual([{ name: "black pepper", often: "usually", late: false, by: "claude" }]);
});

test("a food seen that is on the rule list is still a sighting", () => {
  const s = scan({ name: "Toast", sure: true, foods: [{ food: "alfalfa sprouts", sure: true, concept: "sprouts" }, { food: "dust", sure: true, concept: "made_up" }] });
  expect(s.seen).toEqual([{ concept: "sprouts", sure: true, what: "alfalfa sprouts" }]);
  expect(s.foods?.map((f) => f.name)).toEqual(["alfalfa sprouts", "dust"]);
});

test("junk in the food list is dropped, a repeat is kept once, and only a plain true is sure", () => {
  const s = scan({ name: "Bowl", sure: true, foods: [null, "rice", { food: "  Rice " , sure: "yes" }, { food: "rice", sure: true }, { food: "" }, { food: 4 }] });
  expect(s.foods).toEqual([{ name: "Rice", sure: true }]);
  expect(scan({ name: "Bowl", sure: true, foods: Array.from({ length: 40 }, (_, i) => ({ food: "food " + String.fromCharCode(97 + i), sure: true })) }).foods!.length).toBeLessThanOrEqual(14);
  expect(scan({ name: "Bowl", sure: true }).foods).toEqual([]);
});

test("a usual ingredient on the rule list becomes a guess only when the dish usually has it", () => {
  const s = scan({
    name: "Tortilla soup",
    sure: true,
    usual: [
      { food: "crumbled queso fresco", often: "usually", when: "after", concept: "queso_fresco", why: "It's a common topping." },
      { food: "blue cheese", often: "sometimes", when: "after", concept: "soft_cheese", why: "Some do." },
    ],
  });
  expect(s.likely).toEqual([{ concept: "queso_fresco", why: "It's a common topping." }]);
  expect(s.usual).toEqual([
    { name: "crumbled queso fresco", often: "usually", late: true, by: "claude", concept: "queso_fresco" },
    { name: "blue cheese", often: "sometimes", late: true, by: "claude", concept: "soft_cheese" },
  ]);
});

test("the person can add what the photo missed, and it counts as stated", () => {
  let meal = scanToMeal(scan(scramble)).meal;
  meal = mealReduce(meal, { type: "add", food: "  hot dog " });
  meal = mealReduce(meal, { type: "add", food: "Hot dog" });
  expect(meal.added).toEqual(["hot dog"]);
  meal = mealReduce(meal, { type: "yes" });
  const r = check(mealItem(meal)!);
  const f = r.flags.find((x) => x.rule.id === "deli_meat");
  expect(f?.evidence).toBe("dish");
  expect(f?.level).toBe("check");
  expect(r.text).toBe("hot dog");
  // Adding a food doesn't rename the dish, so what the reader thinks its own dish holds still applies.
  expect(mealItem(meal)?.usual?.length).toBe(1);
});

test("a food can be taken back off, and one that isn't sure can be settled either way", () => {
  const start = scanToMeal(scan({ name: "Toast", sure: true, foods: [{ food: "sprouts", sure: false, concept: "sprouts" }, { food: "bread", sure: true }] })).meal;
  const yes = mealReduce(mealReduce(start, { type: "food", food: "sprouts", keep: true }), { type: "yes" });
  expect(check(mealItem(yes)!).flags.find((f) => f.rule.id === "sprouts")?.level).toBe("avoid");
  const no = mealReduce(mealReduce(start, { type: "food", food: "sprouts", keep: false }), { type: "yes" });
  expect(check(mealItem(no)!).flags).toEqual([]);
  expect(mealFoodNames(no)).toEqual(["bread"]);
  // Left alone, it stays a question.
  expect(check(mealItem(mealReduce(start, { type: "yes" }))!).flags.find((f) => f.rule.id === "sprouts")?.level).toBe("ask");
  const added = mealReduce(start, { type: "add", food: "cheese" });
  expect(mealReduce(added, { type: "food", food: "cheese", keep: false }).added).toEqual([]);
});

test("a food on the care team's list is caught in what was seen, without the reader being told the list", () => {
  const team: Profile = { meds: [], team: "kale" };
  const meal = mealReduce(scanToMeal(scan({ name: "Salad", sure: true, foods: [{ food: "shredded kale", sure: true }] })).meal, { type: "yes" });
  const f = check(mealItem(meal)!, team).flags[0];
  expect(f.rule.kind).toBe("team");
  expect(f.evidence).toBe("seen");
  expect(f.level).toBe("avoid");
  const maybe = check({ name: "Salad", text: "", foods: [{ name: "kale", sure: false }] }, team).flags[0];
  expect([maybe.evidence, maybe.level]).toEqual(["unsure", "ask"]);
  const usual = check({ name: "Salad", text: "", usual: [{ name: "kale", often: "usually", late: false, by: "claude" }] }, team).flags[0];
  expect([usual.evidence, usual.level]).toEqual(["ai", "ask"]);
});

test("a rule about amount isn't set off by a seasoning or by wine cooked into a dish", () => {
  const p: Profile = { meds: ["tac", "tacxr"], team: "" };
  const usual = ["turmeric", "ginger", "white wine"].map((name) => ({ name, often: "usually" as const, late: false, by: "claude" as const }));
  expect(check({ name: "Stew", text: "", usual, foods: [{ name: "ginger", sure: true }] }, p).flags).toEqual([]);
});

test("when meat or egg is on the plate, the list of what a photo can't show names it and says what CDC's safer choice is", () => {
  const rules = activeRules(nobody);
  const lines = mealBlindSpots(rules, [], ["egg", "onion", "ground meat"]);
  expect(lines.find((l) => /cooked through/.test(l))).toBe("Whether this is cooked through: ground meat. Safer: ground meat cooked to 160°F, whole cuts to 145°F with a 3-minute rest, poultry to 165°F.");
  expect(lines.some((l) => /yolk and white are firm/.test(l))).toBe(true);
  // A meatless crumble isn't meat, and an eggplant isn't an egg. The general line stays, because the reader may have missed something.
  const veg = mealBlindSpots(rules, [], ["plant-based ground meat", "eggplant"]);
  expect(veg).toContain("Whether meat, fish or shellfish is cooked through.");
  expect(veg.some((l) => /yolk/.test(l))).toBe(false);
  expect(mealBlindSpots(rules, [], ["shrimp"]).find((l) => /cooked through/.test(l))).toContain("shrimp. Safer: fish cooked to 145°F");
});

test("a usual ingredient Claude tied to a rule is asked about even when its words aren't the rule's own", () => {
  const usual = [{ name: "fresh white cheese", often: "usually" as const, late: true, by: "claude" as const, concept: "queso_fresco" }];
  const f = check({ name: "Tortilla soup", text: "", usual }).flags[0];
  expect([f?.rule.id, f?.level, f?.evidence]).toEqual(["queso_fresco", "ask", "ai"]);
  expect(f?.inferWhy).toBe("This dish is usually made with fresh white cheese. It's often added after cooking.");
  expect(check({ name: "Tortilla soup", text: "", usual: [{ ...usual[0], often: "sometimes" }] }).flags).toEqual([]);
});

test("USDA's recipe is named as the reason when it is where a food came from", () => {
  const f = check({ name: "Salad", text: "", usual: [{ name: "blue cheese", often: "usually", late: false, by: "usda", dish: "Cobb salad" }] }).flags[0];
  expect([f?.evidence, f?.level, f?.inferWhy]).toEqual(["usda", "ask", `USDA's recipe for "Cobb salad" includes blue cheese.`]);
});

test("a usual ingredient is one food, without its cooking notes, and salt and pepper are two", () => {
  const s = scan({ name: "Soup", sure: true, usual: [
    { food: "corn tortillas, fried into strips", often: "usually", when: "after" },
    { food: "salt and black pepper", often: "usually", when: "cooked" },
    { food: "salt", often: "usually", when: "cooked" },
    { food: "half and half", often: "sometimes", when: "after" },
  ] });
  expect(s.usual?.map((u) => u.name)).toEqual(["corn tortillas", "salt", "black pepper", "half and half"]);
  // On a plate the note can be what matters, so it stays.
  expect(scan({ name: "Toast", sure: true, foods: [{ food: "egg, runny yolk", sure: true }] }).foods?.[0].name).toBe("egg, runny yolk");
});

test("a plant or a cheese named after an animal isn't asked about as meat or fish", () => {
  const rules = activeRules({ meds: ["tac"], team: "" });
  const cooked = (food: string) => mealBlindSpots(rules, [], [food]).filter((l) => /cooked through: /.test(l));
  // A photo of a green salad on 28 December 2026 has white crumbles on it that could be read as the first of these.
  for (const food of ["goat cheese", "crumbled goat cheese", "goat's cheese", "goats milk feta", "goat milk yogurt", "oyster mushrooms", "king oyster mushroom", "oyster crackers", "crab apple", "crabapples", "lamb's lettuce", "lambs lettuce", "celery ribs", "ribs of celery", "duck sauce"]) {
    expect(cooked(food), food).toEqual([]);
  }
  for (const food of ["goat", "goat curry", "braised goat with cheese", "ham and goat cheese", "oysters", "fried oysters with mushrooms", "crab", "lamb", "lamb with lettuce", "pork ribs", "duck breast"]) {
    expect(cooked(food), food).toHaveLength(1);
  }
});

test("the reader is asked for a coating it can see and for chopped herbs, and told not to name a spice mix", () => {
  const p = scanPrompt(builtInConcepts());
  expect(p).toMatch(/coating, rub, glaze or spices that show/);
  expect(p).toMatch(/chopped herbs, seeds and thin slices/);
  expect(p).toMatch(/Never name the spices, the spice mix or a cuisine/);
  // The photo that prompted this isn't quoted, so a good read of it shows the instruction works and not that it was given the answer.
  expect(p.toLowerCase()).not.toMatch(/chickpea|scandinavian|feta salad/);
});

test("a second photo that calls a food spiced doesn't list it twice", () => {
  const first = scanToMeal(scan({ foods: [{ food: "roasted chickpeas", sure: true }], name: "Chickpea salad", sure: true })).meal;
  expect(mealSecond(first, scan({ foods: [{ food: "spiced roasted chickpeas", sure: true }], name: "Chickpea salad", sure: true })).foods).toEqual([{ name: "spiced roasted chickpeas", sure: true }]);
});

test("a creamy dressing on the plate is asked about by name, even while the reader is only guessing at it", () => {
  const rules = activeRules(nobody);
  const line = (known: string[], maybe: string[] = []) => mealBlindSpots(rules, [], known, maybe);
  const about = (food: string) => `Whether this is made with raw egg, as Caesar dressing, aioli and homemade mayonnaise often are: ${food}. Safer: made with pasteurized eggs.`;
  // The photo that prompted this: a "Japanese Caesar" the reader could only call a butter lettuce salad, with "Could be creamy dressing".
  expect(line(["butter lettuce", "seaweed"], ["chives", "creamy dressing"])[0]).toBe(about("creamy dressing"));
  for (const food of ["creamy dressing", "creamy yellow sauce", "Caesar dressing", "aioli", "spicy mayo", "tartar sauce", "ranch dressing", "sauce or dressing", "salad dressing"]) expect(line([food])[0], food).toBe(about(food));
  // It takes the place of the general line and is never said twice.
  expect(line(["creamy dressing"]).join(" ")).not.toContain("Raw egg in a dressing, sauce or dessert.");
  for (const food of ["tomato sauce", "soy sauce", "vinaigrette", "vegan mayo", "egg-free dressing", "sour cream", "cream cheese"]) {
    expect(line([food]).join(" "), food).toContain("Raw egg in a dressing, sauce or dessert.");
    expect(line([food]).join(" "), food).not.toContain("Whether this is made with raw egg");
  }
});

test("lines about a food on this plate come before the general ones", () => {
  const lines = mealBlindSpots(activeRules({ meds: ["tac"], team: "" }), [], ["ground beef", "egg", "creamy dressing"]);
  expect(lines.slice(0, 3).map((l) => l.slice(0, 26))).toEqual(["Whether this is made with ", "Whether the egg is cooked ", "Whether this is cooked thr"]);
  expect(lines[3]).toMatch(/^Grapefruit/);
});

test("once the dish's name has raised raw egg, the dressing isn't asked about again", () => {
  const meal = mealReduce(mealReduce(scanToMeal(scan({ foods: [{ food: "creamy dressing", sure: false }], name: "Lettuce salad", sure: false })).meal, { type: "line", text: "Japanese Caesar salad with miso dressing" }), { type: "check" });
  const r = check(mealItem(meal)!);
  expect(r.flags.map((f) => f.rule.id)).toContain("raw_egg");
  expect(mealBlindSpots(activeRules(nobody), r.flags, mealFoodNames(meal), ["creamy dressing"]).join(" ")).not.toMatch(/raw egg/i);
});

test("the reader is told not to ask about look-alikes of the same kind", () => {
  expect(scanPrompt(builtInConcepts())).toMatch(/When the look-alikes are the same kind of food, use one plain name that covers them, such as "chopped green herbs", and set "sure" to true/);
});
