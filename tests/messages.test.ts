import { expect, test } from "vitest";
import { lookupMessage, photoErrorMessage, sourceNote } from "@/lib/messages";

test("every barcode lookup outcome has its own plain message", () => {
  expect(lookupMessage("bad_code")).toBe("That number isn't a real barcode. One digit may be off, so check it against the package.");
  expect(lookupMessage("unreachable")).toBe("Couldn't reach Open Food Facts right now. Photograph the label or type the ingredients.");
  expect(lookupMessage("not_found")).toBe("Open Food Facts doesn't have this barcode. Photograph the label or type the ingredients.");
  expect(lookupMessage("no_ingredients")).toBe("Open Food Facts has this product but no ingredient list. Photograph the label or type the ingredients.");
  expect(lookupMessage("found")).toBe("Found it. Check the ingredients below against the package.");
  expect(lookupMessage("found_usda", "2023-09-14")).toBe(
    "Open Food Facts had no ingredient list for this, so the one below is from USDA FoodData Central, listed Sep 2023. Recipes change. Check it against the package.",
  );
  expect(lookupMessage("found_usda", "")).toBe(
    "Open Food Facts had no ingredient list for this, so the one below is from USDA FoodData Central. Recipes change. Check it against the package.",
  );
  expect(lookupMessage("other_language")).toBe(
    "Open Food Facts has this product, but its ingredient list isn't in English, so the rules can't read it. Photograph the label or type the ingredients.",
  );
});

test("a supplement found in NIH's label database says where it came from, how old it is, and that NIH doesn't check it", () => {
  expect(lookupMessage("found_dsld", "2014-06-25")).toBe(
    "Found it in NIH's Dietary Supplement Label Database, entered Jun 2014. It records what the label said then, and NIH doesn't check it. Check the ingredients below against the bottle.",
  );
  expect(lookupMessage("found_dsld", "")).toBe(
    "Found it in NIH's Dietary Supplement Label Database. It records what the label said then, and NIH doesn't check it. Check the ingredients below against the bottle.",
  );
  expect(lookupMessage("found_dsld", "2014-06-25", true)).toMatch(/entered Jun 2014\. NIH lists this label as off the market\. It records/);
});

test("the line under the form names the source the ingredient list came from and why to double-check it", () => {
  expect(sourceNote()).toEqual({ site: "Open Food Facts", caution: "Volunteers maintain it, so check it against the package." });
  expect(sourceNote("usda")).toEqual({ site: "USDA FoodData Central", caution: "The maker supplied it and it can be out of date, so check it against the package." });
  expect(sourceNote("dsld")).toEqual({
    site: "NIH's Dietary Supplement Label Database",
    caution: "It records what a label said and NIH doesn't check it, so check it against the bottle.",
  });
});

test("an outage is never worded as a missing product", () => {
  expect(lookupMessage("unreachable")).not.toContain("doesn't have");
});

test("photo errors map to plain copy, and unknown codes get the generic line", () => {
  expect(photoErrorMessage("passcode")).toBe("That passcode didn't match. Enter it again.");
  expect(photoErrorMessage("too_large")).toBe("That photo is too large to send. Try a closer shot of just the label.");
  expect(photoErrorMessage("not_configured")).toBe("Photo reading isn't set up on this site yet.");
  expect(photoErrorMessage("claude")).toBe("Claude couldn't read that. Try again, or type the text.");
  expect(photoErrorMessage("too_many")).toBe("Too many wrong passcodes. Wait 10 minutes, then try again.");
  expect(photoErrorMessage("anything_else")).toBe("Something went wrong sending that. Try again, or type the text.");
});
