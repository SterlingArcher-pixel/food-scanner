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

/** What a request was for: a photo to read, a second photo of the same plate, or a typed menu Claude was asked about. */
export type AskKind = "photo" | "second" | "menu";

/** Ends every line about a second photo that couldn't be used. Nothing was lost, and the person should know it. */
const STILL_THERE = " The list from your first photo is still below.";

/** For a second photo that shows something else, or nothing to eat. */
export const SECOND_NOT_SAME = "That second photo didn't look like the same food, so it wasn't used." + STILL_THERE;

/**
 * Why a photo read, or a menu question, failed, in words. `code` is the server's reason. A photo's line ends with the
 * way forward that always works and is named like the button on the main screen: type it in. A plate has no text to type.
 */
export function photoErrorMessage(code: string, kind: AskKind = "photo"): string {
  if (kind === "second") return failed(code, true, ".", "") + STILL_THERE;
  return kind === "photo" ? failed(code, true, ", or type it in.", " Type it in instead.") : failed(code, false, ".", "");
}

/** `orType` ends a line where trying again can help, and `instead` one where it can't. */
function failed(code: string, photo: boolean, orType: string, instead: string): string {
  const who = photo ? "The photo reader" : "Claude";
  switch (code) {
    case "passcode":
      return "That passcode didn't match. Enter it again.";
    case "too_large":
      return "That photo is too large to send." + (orType === "." ? "" : " Try a closer shot of just the label.");
    case "too_many":
      return "Too many wrong passcodes. Wait 10 minutes, then try again.";
    case "too_many_reads":
      return photo ? `That's the limit on photos for now. Try again later${orType}` : "That's the limit on questions to Claude for now. Try again later.";
    case "weak_passcode":
    case "not_configured":
      return "Photo reading isn't set up on this site yet.";
    case "claude_timeout":
      return `${who} took too long. Try again${orType}`;
    case "claude_busy":
      return `${who} is busy right now. Try again in a minute${orType}`;
    case "claude_setup":
      // The key, billing or the model name. Trying again won't help, so it isn't suggested.
      return photo ? "Photo reading isn't working on this site right now." + instead : "Asking Claude isn't working on this site right now.";
    case "claude_reply":
    case "claude":
      return `${who}'s answer couldn't be used. Try again${orType}`;
    default:
      return `Something went wrong sending that. Try again${orType}`;
  }
}

/** What the screen says when the phone itself ended a request: the person stopped it, it ran out of time, or it never got going. */
export function waitStopMessage(why: "cancelled" | "timeout" | "unopened" | "network", kind: AskKind = "photo"): string {
  if (kind === "second") {
    const line = {
      cancelled: "Stopped.",
      timeout: "That took too long, so it was stopped. Check your signal and try again.",
      unopened: "That photo couldn't be opened. Take it again.",
      network: "Couldn't send the photos. Check your connection and try again.",
    }[why];
    return line + STILL_THERE;
  }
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
  if (kind === "second") return "The second photo wasn't sent, because photo reading needs this site's passcode." + STILL_THERE;
  return kind === "photo"
    ? "No photo was sent, because photo reading needs this site's passcode. You can type it in instead."
    : "Claude wasn't asked, because that needs this site's passcode.";
}

/** A recipe as the server returns it. `site` is the page's address without the www. */
export interface FoundRecipe {
  name: string;
  ingredients: string[];
  /** Other recipes on the page. */
  others: number;
  url: string;
  site: string;
  cut?: boolean;
}

/** How opening a recipe link went. Every line that isn't a success ends with what still works. */
export function recipeMessage(code: string, found?: FoundRecipe): string {
  const paste = "paste the ingredients below";
  switch (code) {
    case "found": {
      const n = found?.ingredients.length ?? 0;
      return `Read ${n} ${n === 1 ? "ingredient" : "ingredients"} from ${found?.site}. The result is below.`;
    }
    case "bad_link":
      return `That isn't a link this can open. Copy the recipe page's address, or ${paste}.`;
    case "refused":
      return `That site doesn't let other sites read its pages. Copy the list from the page and ${paste}.`;
    case "not_found":
      return `That page wasn't found. Check the link, or ${paste}.`;
    case "not_page":
      return `That link isn't a web page. Copy the list and ${paste}.`;
    case "no_recipe":
      return `Opened the page, but couldn't find an ingredient list on it. Copy the list and ${paste}.`;
    case "other_language":
      return `That recipe doesn't look like English, and the rules only read English. Translate the list and ${paste}.`;
    case "too_many":
      return `That's the limit on links for now. Try again later, or ${paste}.`;
    default:
      return `Couldn't open that page right now. Try again in a minute, or ${paste}.`;
  }
}

/** The caution beside a recipe that came from a link. The link to the page sits in front of it. */
export function recipeSource(found: FoundRecipe): string {
  return (
    (found.others > 0 ? `This page has ${found.others + 1} recipes, and only this one was read. ` : "") +
    (found.cut ? "The list was too long to read in full, so its end is missing. " : "") +
    "Compare the list with the page. Some sites publish only part of theirs."
  );
}
