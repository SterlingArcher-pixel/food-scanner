import { expect, test } from "vitest";
import { parseOffProduct } from "@/lib/product";
import { RULES } from "@/lib/rules/data";
import { activeRules, checkItem } from "@/lib/rules/engine";
import { OFF_TAG_RULES, tagHits } from "@/lib/rules/off-tags";
import type { Profile } from "@/lib/rules/types";
import { productResult } from "@/lib/scan-apply";

const nobody: Profile = { meds: [], team: "" };
const rules = activeRules(nobody);

test("every Open Food Facts tag in the table points at a food-safety rule that exists", () => {
  const food = new Set(RULES.filter((r) => r.kind === "food").map((r) => r.id));
  for (const [tag, [rule, name]] of Object.entries(OFF_TAG_RULES)) {
    expect(tag, tag).toMatch(/^en:[a-z0-9-]+$/);
    expect(food.has(rule), `${tag} -> ${rule}`).toBe(true);
    expect(name.length, tag).toBeGreaterThan(2);
  }
});

test("known tags become one hit per rule, and anything else is ignored", () => {
  expect(tagHits(["en:seafood", "en:fishes", "en:smoked-fishes", "en:smoked-salmons"])).toEqual([{ concept: "smoked_fish", name: "Smoked fishes" }]);
  expect(tagHits(["en:dairies", "en:cheeses", "en:unpasteurised-cheeses", "en:camemberts"])).toEqual([
    { concept: "unpasteurized", name: "Unpasteurised cheeses" },
    { concept: "soft_cheese", name: "Camemberts" },
  ]);
  expect(tagHits(["en:snacks", "en:canned-sprouts", "en:brussels-sprouts", "fr:pates"])).toEqual([]);
  for (const junk of [undefined, null, "en:smoked-fishes", 7, [null, 3, {}]]) expect(tagHits(junk)).toEqual([]);
});

test("a product's category and label tags are read from Open Food Facts", () => {
  const lox = parseOffProduct("0123456789012", {
    product: { product_name: "Nova", brands: "Acme", ingredients_text: "Salmon, salt", categories_tags: ["en:seafood", "en:smoked-fishes"], labels_tags: ["en:kosher"] },
  });
  expect(lox).toMatchObject({ status: "found", tagged: [{ concept: "smoked_fish", name: "Smoked fishes" }] });
  const milk = parseOffProduct("0123456789012", { product: { product_name: "Farm milk", labels_tags: ["en:unpasteurized"] } });
  expect(milk).toMatchObject({ status: "no_ingredients", tagged: [{ concept: "unpasteurized", name: "Unpasteurized" }] });
  const plain = parseOffProduct("0123456789012", { product: { product_name: "Crackers", ingredients_text: "Flour, salt", categories_tags: ["en:snacks"] } });
  expect(plain.tagged).toBeUndefined();
});

test("a category tag raises the rule's flag when neither the name nor the ingredients say it", () => {
  const item = { name: "Nova", text: "Salmon, salt", tagged: [{ concept: "smoked_fish", name: "Smoked fishes" }] };
  const r = checkItem(item, rules, nobody, "product");
  expect(r.flags).toHaveLength(1);
  expect(r.flags[0]).toMatchObject({ evidence: "category", matched: "Smoked fishes", level: "avoid" });
  expect(r.flags[0].rule.id).toBe("smoked_fish");
  expect(r.verdict).toBe("avoid");
});

test("words on the product itself win over a tag, and the flag is not doubled", () => {
  const item = { name: "Smoked salmon", text: "Salmon, salt", tagged: [{ concept: "smoked_fish", name: "Smoked fishes" }] };
  const flags = checkItem(item, rules, nobody, "product").flags;
  expect(flags).toHaveLength(1);
  expect(flags[0].evidence).toBe("name");
});

test("a tag only ever adds a flag: with no tags the result is exactly what it was", () => {
  const item = { name: "Brie", text: "Pasteurized milk, salt, cultures" };
  expect(checkItem({ ...item, tagged: [] }, rules, nobody, "product")).toEqual(checkItem(item, rules, nobody, "product"));
  const tagged = checkItem({ ...item, tagged: [{ concept: "deli_salad", name: "Coleslaw" }] }, rules, nobody, "product").flags.map((f) => f.rule.id);
  expect(tagged).toEqual(expect.arrayContaining(["soft_cheese", "deli_salad"]));
});

test("tags are for packaged products, a tag for a rule that is off or unknown does nothing", () => {
  const tagged = [{ concept: "smoked_fish", name: "Smoked fishes" }, { concept: "no_such_rule", name: "Nothing" }];
  expect(checkItem({ name: "Bagel plate", text: "bagel, cream cheese", tagged }, rules, nobody, "menu").flags).toEqual([]);
  expect(checkItem({ name: "Nova", text: "Salmon", tagged: [tagged[1]] }, rules, nobody, "product").flags).toEqual([]);
});

test("the screen's product check passes the tags along", () => {
  const r = productResult({ brand: "Acme", name: "Nova", text: "" }, rules, nobody, [{ concept: "smoked_fish", name: "Smoked fishes" }]);
  expect(r.flags.map((f) => f.rule.id)).toEqual(["smoked_fish"]);
  expect(productResult({ brand: "Acme", name: "Nova", text: "" }, rules, nobody).flags).toEqual([]);
});

test("category tags survive when USDA supplies the ingredient list", async () => {
  const { withUsda } = await import("@/lib/fdc");
  const off = parseOffProduct("0123456789012", { product: { product_name: "Nova", categories_tags: ["en:smoked-fishes"] } });
  const filled = withUsda(off, { name: "NOVA", brand: "ACME", ingredients: "SALMON, SALT.", listed: "2024-01-02", url: "usda" });
  expect(filled).toMatchObject({ status: "found", source: "usda", tagged: [{ concept: "smoked_fish", name: "Smoked fishes" }] });
});

test("tags belong to the product that was looked up: they stop applying once the name on screen is a different one", async () => {
  const { tagsFor } = await import("@/lib/scan-apply");
  const held = { name: "Nova", hits: [{ concept: "smoked_fish", name: "Smoked fishes" }] };
  expect(tagsFor(held, "Nova")).toEqual(held.hits);
  expect(tagsFor(held, " Nova ")).toEqual(held.hits);
  expect(tagsFor(held, "Granola bar")).toEqual([]);
  expect(tagsFor({ name: "", hits: held.hits }, "")).toEqual(held.hits);
  expect(tagsFor(null, "Nova")).toEqual([]);
});
