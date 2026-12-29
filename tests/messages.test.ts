import { expect, test } from "vitest";
import { lookupMessage, noPasscodeMessage, NOT_FOOD_PHOTO, photoErrorMessage, sourceNote, waitStopMessage } from "@/lib/messages";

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
  expect(photoErrorMessage("too_many")).toBe("Too many wrong passcodes. Wait 10 minutes, then try again.");
  expect(photoErrorMessage("anything_else")).toBe("Something went wrong sending that. Try again, or type it in.");
});

test("a photo read that failed says why, and what to do that works for a plate as well as a label", () => {
  expect(photoErrorMessage("claude_timeout")).toBe("The photo reader took too long. Try again, or type it in.");
  expect(photoErrorMessage("claude_busy")).toBe("The photo reader is busy right now. Try again in a minute, or type it in.");
  // Trying again won't fix a bad key or a billing problem, so this one doesn't suggest it.
  expect(photoErrorMessage("claude_setup")).toBe("Photo reading isn't working on this site right now. Type it in instead.");
  expect(photoErrorMessage("claude_reply")).toBe("The photo reader's answer couldn't be used. Try again, or type it in.");
  // The code older servers send.
  expect(photoErrorMessage("claude")).toBe(photoErrorMessage("claude_reply"));
  // A plate has no text to type. The way forward is named the same as the button on the main screen.
  for (const code of ["claude_timeout", "claude_busy", "claude_setup", "claude_reply", "claude", ""]) {
    expect(photoErrorMessage(code), code).not.toContain("type the text");
    expect(photoErrorMessage(code), code).toMatch(/[Tt]ype it in/);
  }
});

test("the same failures on a menu question don't tell the person to type what they already typed", () => {
  expect(photoErrorMessage("claude_timeout", "menu")).toBe("Claude took too long. Try again.");
  expect(photoErrorMessage("claude_busy", "menu")).toBe("Claude is busy right now. Try again in a minute.");
  expect(photoErrorMessage("claude_setup", "menu")).toBe("Asking Claude isn't working on this site right now.");
  expect(photoErrorMessage("claude_reply", "menu")).toBe("Claude's answer couldn't be used. Try again.");
  expect(photoErrorMessage("", "menu")).toBe("Something went wrong sending that. Try again.");
  expect(photoErrorMessage("passcode", "menu")).toBe("That passcode didn't match. Enter it again.");
});

test("a read the phone stopped says so, and each cause has its own line", () => {
  expect(waitStopMessage("cancelled")).toBe("Stopped. Take the photo again, or type it in.");
  expect(waitStopMessage("timeout")).toBe("That took too long, so it was stopped. Check your signal and try again, or type it in.");
  expect(waitStopMessage("unopened")).toBe("That photo couldn't be opened. Take it again, or type it in.");
  expect(waitStopMessage("network")).toBe("Couldn't send the photo. Check your connection and try again, or type it in.");
  expect(waitStopMessage("cancelled", "menu")).toBe("Stopped.");
  expect(waitStopMessage("timeout", "menu")).toBe("That took too long, so it was stopped. Check your signal and try again.");
  expect(waitStopMessage("network", "menu")).toBe("Couldn't reach the site. Check your connection and try again.");
});

test("closing the passcode box without one says the photo wasn't sent and what still works", () => {
  expect(noPasscodeMessage("photo")).toBe("No photo was sent, because photo reading needs this site's passcode. You can type it in instead.");
  expect(noPasscodeMessage("menu")).toBe("Claude wasn't asked, because that needs this site's passcode.");
});

test("a photo that was read and isn't food points to the same way forward", () => {
  expect(NOT_FOOD_PHOTO).toBe("That photo didn't look like a food label, a menu or a plate of food. Try another, or type it in.");
});

test("someone who reaches the photo limit is told to come back later, and that typing still works", () => {
  expect(photoErrorMessage("too_many_reads")).toBe("That's the limit on photos for now. Try again later, or type it in.");
  expect(photoErrorMessage("too_many_reads", "menu")).toBe("That's the limit on questions to Claude for now. Try again later.");
});
