/* Reviewer calls from the miss test that a source or a standard recipe settles. See "Reviewer calls settled" in docs/decisions.md. */
import { expect, test } from "vitest";
import { activeRules, checkItem } from "@/lib/rules/engine";
import type { MedId, Mode, Profile } from "@/lib/rules/types";

const all: Profile = { meds: ["tac", "tacxr", "cyc", "sir", "evr", "myc"] as MedId[], team: "" };
const ids = (name: string, text = "", mode: Mode = "menu") =>
  checkItem({ name, text }, activeRules(all), all, mode).flags.map((f) => f.rule.sameAs || f.rule.id);
const label = (name: string, text: string) => ids(name, text, "product");

test("the extended-release labels say alcoholic beverages: wine cured into salami or Armagnac in pâté is not a drink", () => {
  expect(label("SALAMI", "VENSION, BERKSHIRE PORK MEAT, SEA SALT, NONFAT DRY MILK, RED WINE, SPICES")).not.toContain("alcohol_xr");
  expect(label("CHICKEN LIVER PATE", "CHICKEN LIVER, CHICKEN FAT, SEA SALT, ARMAGNAC, CANE SUGAR")).not.toContain("alcohol_xr");
  // The drink itself still is, whether the name, the first ingredient or an alcohol statement says so.
  expect(label("Cabernet Sauvignon", "Grapes, sulfites")).toContain("alcohol_xr");
  expect(label("Pale Ale", "Water, malted barley, hops, yeast")).toContain("alcohol_xr");
  expect(label("Black Cherry Seltzer", "Carbonated water, cane sugar, natural flavor. 5% alc/vol")).toContain("alcohol_xr");
  expect(label("Sangria mix", "Red wine, orange juice, sugar")).toContain("alcohol_xr");
});

test("sherry in a vinaigrette is not a drink, even with a word between", () => {
  expect(ids("POWER BOWL", "shredded kale, quinoa, goat cheese, sherry shallot vinaigrette")).not.toContain("alcohol_xr");
  expect(ids("Sherry flight")).toContain("alcohol_xr");
});

test("fish roe on a sushi roll is raw", () => {
  expect(ids("SHRIMP TEMPURA ROLL", "Tempura fried shrimp, cucumber, avocado, masago, eel sauce")).toContain("raw_fish");
  expect(ids("SPIDER ROLL", "Fried Soft shell crab, cucumber, avocado, masago, eel sauce, spicy sauce")).toContain("raw_fish");
  expect(ids("SPICY LOBSTER ROLL", "Lobster meat, avocado, tobiko, spicy sauce")).toContain("raw_fish");
  expect(ids("CALIFORNIA ROLL")).not.toContain("raw_fish");
});

test("recipes that usually come with a runny egg or pink beef", () => {
  expect(ids("Krapow Gai Kai Dow", "thai street food style spicy basil ground chicken served with crispy fried egg")).toContain("raw_egg");
  expect(ids("HOKKAIDO DON", "Salmon belly, squid, ebi, uni, bonito-soy sauce")).not.toContain("raw_egg");
  expect(ids("Chupe de Camarones", "Creamy shrimp soup with potatoes, pumpkin, egg and milk")).toContain("raw_egg");
  expect(ids("Homemade Ice-cream", "thai tea ice-cream, coconut ice-cream")).toContain("raw_egg");
  expect(ids("Nam Tok", "grilled sliced of marinated tender beef mixed in lime juice, onions, hot peppers, mint")).toContain("raw_meat");
});

test("juice made with fresh fruit at a restaurant is asked about; juice by the glass with no such word is not", () => {
  expect(ids("FOUR FLOWERS JUICE", "orange, fresh pineapple, banana & pomegranate juice")).toContain("unpasteurized");
  expect(ids("Juices (By The Glass)", "Choose from mango, apple, or orange.")).not.toContain("unpasteurized");
});
