/*
 * CDC outbreak notices.
 * CDC's "Current Outbreaks" page draws its table of notices from a CSV file, newest first, with the columns
 * Contaminated Food, Germ and Year. The food cell is a link to the notice. This reads that file.
 * The list doesn't say which outbreaks have ended, so notices from the last six months are shown as recent, not current.
 */
import { inBrowser, reason, requestHeaders } from "@/lib/fetching";
import { cleanText } from "@/lib/text";
import { foldWords, stemWord } from "@/lib/words";

export interface Notice {
  /** The food as CDC names it, e.g. "Raw Oysters". */
  food: string;
  germ: string;
  /** "Oct 2026", or just the year when the notice's address carries no month. */
  when: string;
  url: string;
}

const CDC_ORIGIN = "https://www.cdc.gov";
export const CDC_PAGE = "https://www.cdc.gov/foodborne-outbreaks/outbreaks/index.html";
/** Where the list lived on 17 Dec 2026. Used when the page can't be read to find the current address. */
export const CDC_LIST_FALLBACK = "https://www.cdc.gov/foodborne-outbreaks/media/files/2024/04/full-outbreak-list.csv";
export const RECENT_MONTHS = 6;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A cdc.gov address, or null. Nothing off CDC's site is ever linked or fetched. */
function onCdc(href: string): string | null {
  try {
    const u = new URL(href, CDC_ORIGIN);
    return u.protocol === "https:" && u.hostname === "www.cdc.gov" ? u.toString() : null;
  } catch {
    return null;
  }
}

/** The address of the notice list, as CDC's page names it. Null when the page doesn't name one. */
export function listUrlFromPage(html: string): string | null {
  const m = String(html || "").match(/data-file\s*=\s*["']([^"']+\.csv)["']/i);
  return m ? onCdc(m[1]) : null;
}

/** Minimal CSV reader: quoted cells, doubled quotes, commas and line breaks inside quotes. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const s = String(text || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(cell);
      cell = "";
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

/**
 * The month and year a notice was posted, read from its address: -10-26, /07-26/, -june-2026 or -022025.
 * Old addresses hold other numbers (a day, a strain), so a date is believed only when it agrees with the
 * list's Year column and isn't in the future. Otherwise only the year is known.
 */
function postedAt(href: string, year: number, now: Date): { year: number; month: number | null } {
  const path = href.toLowerCase();
  let found: { year: number; month: number } | null = null;
  const short = path.match(/(?:^|[-/])(\d{1,2})-(\d{2})(?=[/.]|$)/);
  const named = path.match(/-(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*-(\d{4})(?=[/.]|$)/);
  const packed = path.match(/-(\d{2})(20\d{2})(?=[/.]|$)/);
  if (short) found = { year: 2000 + Number(short[2]), month: Number(short[1]) };
  else if (named) found = { year: Number(named[2]), month: MONTHS.findIndex((m) => m.toLowerCase() === named[1]) + 1 };
  else if (packed) found = { year: Number(packed[2]), month: Number(packed[1]) };
  if (!found || found.month < 1 || found.month > 12 || Math.abs(found.year - year) > 1) return { year, month: null };
  const ahead = (found.year - now.getUTCFullYear()) * 12 + (found.month - (now.getUTCMonth() + 1));
  return ahead > 0 ? { year, month: null } : found;
}

function isRecent(at: { year: number; month: number | null }, now: Date): boolean {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() + 1;
  if (at.month === null) return at.year === y || (at.year === y - 1 && m <= RECENT_MONTHS);
  const ago = (y - at.year) * 12 + (m - at.month);
  return ago >= 0 && ago <= RECENT_MONTHS;
}

/** How many rows from the top must be readable. The recent notices are always inside this. */
const MUST_READ = 25;

/**
 * Recent notices from CDC's list. Throws when the file isn't the expected table, or when a row near the top
 * can't be read, so a changed format is never mistaken for "no notices". An empty result means every notice is old.
 */
export function parseCdcList(csv: string, now: Date): Notice[] {
  const rows = parseCsv(csv);
  const header = (rows[0] || []).map((h) => cleanText(h).toLowerCase());
  if (!/food/.test(header[0] || "") || !/germ/.test(header[1] || "") || !/year/.test(header[2] || "")) {
    throw new Error("unreadable");
  }
  const data = rows.slice(1);
  if (!data.length) throw new Error("unreadable");
  const out: Notice[] = [];
  data.forEach((row, i) => {
    const link = (row[0] || "").match(/<a\b[^>]*\bhref\s*=\s*["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/i);
    const food = cleanText(link ? link[2] : row[0]);
    const year = Number(cleanText(row[2]));
    if (!food || !Number.isInteger(year) || year < 1990) {
      if (i < MUST_READ) throw new Error("unreadable");
      return;
    }
    const href = link ? link[1] : "";
    const at = postedAt(href, year, now);
    if (!isRecent(at, now)) return;
    out.push({
      food,
      germ: cleanText(row[1]),
      when: at.month ? `${MONTHS[at.month - 1]} ${at.year}` : String(at.year),
      url: (href && onCdc(href)) || CDC_PAGE,
    });
  });
  return out;
}

/** Words that describe a food without changing what it is. A notice for "Organic Carrots" is about carrots. */
const DESCRIBES = new Set([
  "fresh", "organic", "whole", "sliced", "diced", "chopped", "shredded", "ground", "cut", "pre", "precut", "ready",
  "eat", "to", "style", "brand", "mini", "baby", "large", "small", "mixed", "bagged", "packaged", "prepackaged",
  "bulk", "imported", "various", "multiple", "other", "certain", "some", "selected", "recalled", "the", "a", "of",
  "powder", "capsule",
]);
/**
 * Words that say what state the food is in. They change what the notice is about: raw milk cheese is not cheese,
 * and a shell egg is not the egg in a cookie. A product's name rarely carries them (an egg carton says "Eggs"),
 * so they are required in an ingredient list but not in a name.
 */
const STATE = new Set(["raw", "shell", "frozen", "powdered", "soft", "hard", "dried", "cooked", "uncooked", "smoked", "canned"]);
/** For these, "raw" is the whole point of a notice and the ordinary version is everywhere, so a name must say it too. */
const RAW_IS_THE_POINT = new Set(["milk", "dairy", "cheese", "flour", "dough", "juice", "cider"]);
/** Words that stand for food in general. */
const NOT_A_FOOD = new Set(["food", "product", "source", "item", "supplement", "unknown"]);
/** In "Meats Sliced at Delis" and "Onions Served at ...", what follows is where, not what. */
const WHERE = new Set(["served", "sold", "from", "at", "in", "by"]);

/**
 * The foods a notice names. Each is a list of words that must all appear. "Requeson/Soft Ricotta Cheese" gives
 * [["requeson"], ["soft", "ricotta", "cheese"]]. A notice that names no food ("Ready-to-Eat Foods") gives none.
 */
export function noticeTerms(food: string): string[][] {
  const terms: string[][] = [];
  for (const part of String(food || "").split(/[/,&]|\band\b|\bor\b/i)) {
    let words = foldWords(part).filter((w) => /^[a-z]+$/.test(w));
    const where = words.findIndex((w, i) => i > 0 && WHERE.has(w));
    if (where > 0) words = words.slice(0, where);
    const core = [...new Set(words.map(stemWord).filter((w) => !DESCRIBES.has(w) && !NOT_A_FOOD.has(w)))];
    if (core.some((w) => !STATE.has(w))) terms.push(core);
  }
  return terms;
}

const wordSet = (s: string) => {
  const have = new Set(foldWords(s).map(stemWord));
  if (/unpasteuri[sz]ed/i.test(s)) have.add("raw");
  return have;
};

/** Kinds of sprout. A plate or a menu that names one means that one. */
const SPROUT_KINDS = new Set(["alfalfa", "clover", "radish", "broccoli", "mung", "bean", "brussel", "brussels", "lentil", "pea", "onion", "wheat", "sunflower"]);
/** True when it holds sprouts and doesn't say which: "raw sprouts", not "Brussels sprouts". */
function sproutsUnnamed(s: string): boolean {
  const words = foldWords(s);
  return words.some((w, i) => /^sprouts?$/.test(w) && !SPROUT_KINDS.has(words[i - 1] ?? ""));
}

/**
 * Notices naming a food that this item is, or lists. Whole words, plural-tolerant.
 * The name is compared on the food alone: an egg carton matches "Shell Eggs".
 * The ingredient or description text must name the food as the notice does, state included, so the milk and
 * cheese in a bag of chips don't match "Raw Milk Cheese". Every recent notice is listed on screen either way.
 * `served`: a plate or a menu, where "sprouts" alone could be the kind a notice is about. A package can carry that word as a store's name.
 */
export function matchNotices(notices: Notice[], name: string, text: string, served = false): Notice[] {
  const inName = wordSet(name);
  const inAll = wordSet(name + " " + text);
  const anySprouts = served && (sproutsUnnamed(name) || sproutsUnnamed(text));
  return notices.filter((n) =>
    noticeTerms(n.food).some((words) => {
      if (anySprouts && words.includes("sprout")) return true;
      const rawMatters = words.some((w) => RAW_IS_THE_POINT.has(w));
      const food = words.filter((w) => !STATE.has(w) || (w === "raw" && rawMatters));
      return food.every((w) => inName.has(w)) || words.every((w) => inAll.has(w));
    }),
  );
}

/**
 * The one line above the notices. `recent` is how many notices the list holds from the last six months.
 * `nameOnly` is set when a product has no ingredient list on file, so only its name could be checked.
 */
export function outbreakHeadline(status: "ok" | "error", recent: number, matched: number, time: string, nameOnly = false): string {
  if (status === "error") return "Couldn't check CDC right now.";
  if (recent === 0) return `CDC's list shows no outbreak notice from the last ${RECENT_MONTHS} months, as of ${time}`;
  if (matched === 0) {
    return nameOnly
      ? `No recent CDC outbreak notice names a food in this product's name, as of ${time}. The ingredients weren't checked.`
      : `No recent CDC outbreak notice names a food in this item, as of ${time}`;
  }
  return matched === 1
    ? `A recent CDC outbreak notice names a food in this item, as of ${time}`
    : `${matched} recent CDC outbreak notices name a food in this item, as of ${time}`;
}

/** Every failure throws with what happened, for the server log. The screen only ever shows "couldn't check". */
async function getText(url: string, fetchImpl: typeof fetch, accept: string): Promise<string> {
  let res: Response;
  let text: string;
  try {
    res = await fetchImpl(url, { headers: requestHeaders(accept), signal: AbortSignal.timeout(10000) });
    text = await res.text();
  } catch (e) {
    throw new Error("unreachable: " + reason(e));
  }
  if (!res.ok) throw new Error(`unreachable: HTTP ${res.status} ${text.slice(0, 120).replace(/\s+/g, " ")}`);
  return text;
}

/**
 * Read CDC's list. The page is asked first for the list's current address; if the page can't be read,
 * the last known address is tried. Throws on any failure, so an outage is never read as "no notices".
 */
export async function cdcNotices(
  fetchImpl: typeof fetch = fetch,
  now: Date = new Date(),
  /** A browser may read CDC's list but not its page, so there the last known address is used directly. */
  askPage: boolean = !inBrowser(),
): Promise<Notice[]> {
  let listUrl = CDC_LIST_FALLBACK;
  let pageError = "";
  if (askPage) {
    try {
      listUrl = listUrlFromPage(await getText(CDC_PAGE, fetchImpl, "text/html")) || CDC_LIST_FALLBACK;
    } catch (e) {
      pageError = ` (page: ${reason(e)})`; // fall through to the last known address
    }
  }
  try {
    return parseCdcList(await getText(listUrl, fetchImpl, "text/csv,*/*"), now);
  } catch (e) {
    throw new Error(reason(e).replace(/^Error: /, "") + pageError);
  }
}
