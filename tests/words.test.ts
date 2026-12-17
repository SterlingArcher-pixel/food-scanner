import { expect, test } from "vitest";
import { foldWords, stemWord } from "@/lib/words";

test("a plural and its singular reduce to the same word", () => {
  const pairs = [
    ["peaches", "peach"], ["tomatoes", "tomato"], ["strawberries", "strawberry"], ["cookies", "cookie"],
    ["mushrooms", "mushroom"], ["eggs", "egg"], ["cheeses", "cheese"], ["jalapenos", "jalapeno"], ["pies", "pie"],
    ["oysters", "oyster"], ["sprouts", "sprout"], ["carrots", "carrot"],
  ];
  for (const [plural, singular] of pairs) expect(stemWord(plural), plural).toBe(stemWord(singular));
});

test("words that only look plural are left alone", () => {
  expect(stemWord("hummus")).toBe("hummus");
  expect(stemWord("swiss")).toBe("swiss");
  expect(stemWord("asparagus")).toBe("asparagus");
});

test("foldWords lowercases and drops accents and apostrophes", () => {
  expect(foldWords("Boar\u2019s Head Jalape\u00f1o 12-oz")).toEqual(["boars", "head", "jalapeno", "12", "oz"]);
});
