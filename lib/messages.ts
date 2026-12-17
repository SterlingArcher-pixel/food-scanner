/* Plain copy for lookup and photo outcomes. An outage is never worded as a missing product. */

export type LookupOutcome = "bad_code" | "unreachable" | "not_found" | "no_ingredients" | "found";

export function lookupMessage(kind: LookupOutcome): string {
  switch (kind) {
    case "bad_code":
      return "That doesn't look like a barcode. Check the digits.";
    case "unreachable":
      return "Couldn't reach Open Food Facts right now. Photograph the label or type the ingredients.";
    case "not_found":
      return "Open Food Facts doesn't have this barcode. Photograph the label or type the ingredients.";
    case "no_ingredients":
      return "Open Food Facts has this product but no ingredient list. Photograph the label or type the ingredients.";
    case "found":
      return "Found it. Check the ingredients below against the package.";
  }
}

export function photoErrorMessage(code: string): string {
  switch (code) {
    case "passcode":
      return "That passcode didn't match. Enter it again.";
    case "too_large":
      return "That photo is too large to send. Try a closer shot of just the label.";
    case "not_configured":
      return "Photo reading isn't set up on this site yet.";
    case "claude":
      return "Claude couldn't read that. Try again, or type the text.";
    default:
      return "Something went wrong sending that. Try again, or type the text.";
  }
}
