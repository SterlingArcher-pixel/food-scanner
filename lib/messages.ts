/* Plain copy for lookup and photo outcomes. An outage is never worded as a missing product. */

export type LookupOutcome = "bad_code" | "unreachable" | "not_found" | "no_ingredients" | "other_language" | "found" | "found_usda";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** `listed` is the date of a USDA listing, YYYY-MM-DD, for the found_usda outcome. */
export function lookupMessage(kind: LookupOutcome, listed = ""): string {
  switch (kind) {
    case "bad_code":
      return "That doesn't look like a barcode. Check the digits.";
    case "unreachable":
      return "Couldn't reach Open Food Facts right now. Photograph the label or type the ingredients.";
    case "not_found":
      return "Open Food Facts doesn't have this barcode. Photograph the label or type the ingredients.";
    case "no_ingredients":
      return "Open Food Facts has this product but no ingredient list. Photograph the label or type the ingredients.";
    case "other_language":
      return "Open Food Facts has this product, but its ingredient list isn't in English, so the rules can't read it. Photograph the label or type the ingredients.";
    case "found":
      return "Found it. Check the ingredients below against the package.";
    case "found_usda": {
      const m = listed.match(/^(\d{4})-(\d{2})/);
      const when = m && MONTHS[Number(m[2]) - 1] ? `, listed ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : "";
      return `Open Food Facts had no ingredient list for this, so the one below is from USDA FoodData Central${when}. Recipes change. Check it against the package.`;
    }
  }
}

export function photoErrorMessage(code: string): string {
  switch (code) {
    case "passcode":
      return "That passcode didn't match. Enter it again.";
    case "too_large":
      return "That photo is too large to send. Try a closer shot of just the label.";
    case "too_many":
      return "Too many wrong passcodes. Wait 10 minutes, then try again.";
    case "weak_passcode":
    case "not_configured":
      return "Photo reading isn't set up on this site yet.";
    case "claude":
      return "Claude couldn't read that. Try again, or type the text.";
    default:
      return "Something went wrong sending that. Try again, or type the text.";
  }
}
