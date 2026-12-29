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

/** For a photo that was read and is none of the three things the app checks. */
export const NOT_FOOD_PHOTO = "That photo didn't look like a food label, a menu or a plate of food. Try another, or type it in.";

/** What a failed request was for: a photo to read, or a typed menu Claude was asked about. */
export type AskKind = "photo" | "menu";

/**
 * Why a photo read, or a menu question, failed, in words. `code` is the server's reason. A photo's line ends with the
 * way forward that always works and is named like the button on the main screen: type it in. A plate has no text to type.
 */
export function photoErrorMessage(code: string, kind: AskKind = "photo"): string {
  const photo = kind === "photo";
  const who = photo ? "The photo reader" : "Claude";
  const orType = photo ? ", or type it in." : ".";
  switch (code) {
    case "passcode":
      return "That passcode didn't match. Enter it again.";
    case "too_large":
      return "That photo is too large to send. Try a closer shot of just the label.";
    case "too_many":
      return "Too many wrong passcodes. Wait 10 minutes, then try again.";
    case "too_many_reads":
      return photo ? "That's the limit on photos for now. Try again later, or type it in." : "That's the limit on questions to Claude for now. Try again later.";
    case "weak_passcode":
    case "not_configured":
      return "Photo reading isn't set up on this site yet.";
    case "claude_timeout":
      return `${who} took too long. Try again${orType}`;
    case "claude_busy":
      return `${who} is busy right now. Try again in a minute${orType}`;
    case "claude_setup":
      // The key, billing or the model name. Trying again won't help, so it isn't suggested.
      return photo ? "Photo reading isn't working on this site right now. Type it in instead." : "Asking Claude isn't working on this site right now.";
    case "claude_reply":
    case "claude":
      return `${who}'s answer couldn't be used. Try again${orType}`;
    default:
      return `Something went wrong sending that. Try again${orType}`;
  }
}

/** What the screen says when the phone itself ended a request: the person stopped it, it ran out of time, or it never got going. */
export function waitStopMessage(why: "cancelled" | "timeout" | "unopened" | "network", kind: AskKind = "photo"): string {
  const photo = kind === "photo";
  switch (why) {
    case "cancelled":
      return photo ? "Stopped. Take the photo again, or type it in." : "Stopped.";
    case "timeout":
      return "That took too long, so it was stopped. Check your signal and try again" + (photo ? ", or type it in." : ".");
    case "unopened":
      return "That photo couldn't be opened. Take it again, or type it in.";
    case "network":
      return photo ? "Couldn't send the photo. Check your connection and try again, or type it in." : "Couldn't reach the site. Check your connection and try again.";
  }
}

/** After the passcode box is closed without a passcode. Nothing was sent, and the person should know what still works. */
export function noPasscodeMessage(kind: AskKind): string {
  return kind === "photo"
    ? "No photo was sent, because photo reading needs this site's passcode. You can type it in instead."
    : "Claude wasn't asked, because that needs this site's passcode.";
}
