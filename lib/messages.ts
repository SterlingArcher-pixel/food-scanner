/* Plain copy for lookup and photo outcomes. An outage is never worded as a missing product. */

export type LookupOutcome = "bad_code" | "unreachable" | "not_found" | "no_ingredients" | "other_language" | "found" | "found_usda" | "found_dsld";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const monthYear = (listed: string) => {
  const m = listed.match(/^(\d{4})-(\d{2})/);
  return m && MONTHS[Number(m[2]) - 1] ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : "";
};

/**
 * `listed` is the date of a USDA listing or an NIH label entry, YYYY-MM-DD.
 * `offMarket` is true when NIH marks a supplement label as no longer sold.
 */
export function lookupMessage(kind: LookupOutcome, listed = "", offMarket = false): string {
  switch (kind) {
    case "bad_code":
      return "That number isn't a real barcode. One digit may be off, so check it against the package.";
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
      const when = monthYear(listed) ? `, listed ${monthYear(listed)}` : "";
      return `Open Food Facts had no ingredient list for this, so the one below is from USDA FoodData Central${when}. Recipes change. Check it against the package.`;
    }
    case "found_dsld": {
      const when = monthYear(listed) ? `, entered ${monthYear(listed)}` : "";
      const gone = offMarket ? " NIH lists this label as off the market." : "";
      return `Found it in NIH's Dietary Supplement Label Database${when}.${gone} It records what the label said then, and NIH doesn't check it. Check the ingredients below against the bottle.`;
    }
  }
}

/** The line under the form: which service the ingredient list came from, and why to check it against the product. */
export function sourceNote(source?: "usda" | "dsld"): { site: string; caution: string } {
  if (source === "usda") return { site: "USDA FoodData Central", caution: "The maker supplied it and it can be out of date, so check it against the package." };
  if (source === "dsld") {
    return { site: "NIH's Dietary Supplement Label Database", caution: "It records what a label said and NIH doesn't check it, so check it against the bottle." };
  }
  return { site: "Open Food Facts", caution: "Volunteers maintain it, so check it against the package." };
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
