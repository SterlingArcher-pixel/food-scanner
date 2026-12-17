/* CDC outbreak notices. CDC publishes these on a web page, not a feed, so this reads link titles and fails visibly. */
import { cleanText } from "@/lib/text";

export interface Notice {
  title: string;
  foods: string[];
  url: string;
}

const CDC_ORIGIN = "https://www.cdc.gov";
export const CDC_PAGE = "https://www.cdc.gov/foodborne-outbreaks/active-investigations/index.html";

/** Phrases that don't name a food. */
const NOT_A_FOOD = new Set(["food", "product", "source", "item"]);

function singular(w: string): string {
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (/(ch|sh|x|ss|z|o)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

function wordsOf(s: string): string[] {
  return String(s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z]+/)
    .filter(Boolean)
    .map(singular);
}

/** The part of a notice title that names the food, or "" when the title isn't an outbreak notice. */
function foodsPart(title: string): string {
  const linked = title.match(/outbreaks?\s+linked\s+to\s+(.+)$/i);
  if (linked) return linked[1];
  const alert = title.match(/^(?:food safety alert|investigation notice|outbreak notice|outbreak advisory)\s*:\s*(.+)$/i);
  return alert ? alert[1] : "";
}

function toFoods(text: string): string[] {
  const foods: string[] = [];
  for (const part of text.split(/,|&|\band\b|\bor\b/i)) {
    const head = part.split(/\b(?:sliced|served|sold|from|at|in)\b/i)[0];
    const words = wordsOf(head);
    if (!words.length || words.includes("unknown")) continue;
    const phrase = words.join(" ");
    if (NOT_A_FOOD.has(phrase)) continue;
    if (!foods.includes(phrase)) foods.push(phrase);
  }
  return foods;
}

function absolute(href: string): string {
  try {
    return new URL(href, CDC_ORIGIN).toString();
  } catch {
    return CDC_PAGE;
  }
}

/** CDC notice addresses usually end in -MM-YY. Anything dated more than 12 months back is a past outbreak. */
function isOld(url: string, now: Date): boolean {
  const m = url.match(/-(\d{2})-(\d{2})(?=\/|\.|$)/);
  if (!m) return false;
  const month = Number(m[1]);
  if (month < 1 || month > 12) return false;
  const months = (now.getUTCFullYear() - (2000 + Number(m[2]))) * 12 + (now.getUTCMonth() + 1 - month);
  return months > 12;
}

export function parseCdcNotices(html: string, now: Date): Notice[] {
  let body = String(html || "");
  // Stop at the first heading that introduces past notices.
  for (const h of body.matchAll(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi)) {
    if (/since 2006|\bpast\b/i.test(cleanText(h[1]))) {
      body = body.slice(0, h.index);
      break;
    }
  }
  const out: Notice[] = [];
  const seen = new Set<string>();
  for (const a of body.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const title = cleanText(a[2]);
    const foods = toFoods(foodsPart(title));
    if (!foods.length) continue;
    const url = absolute(a[1]);
    if (isOld(url, now) || seen.has(title.toLowerCase())) continue;
    seen.add(title.toLowerCase());
    out.push({ title, foods, url });
  }
  return out;
}

/** Notices naming a food that appears in the text. Whole words, plural-tolerant. */
export function matchNotices(notices: Notice[], text: string): Notice[] {
  const have = new Set(wordsOf(text));
  return notices.filter((n) => n.foods.some((food) => food.split(" ").every((w) => have.has(w))));
}

export function outbreakHeadline(status: "ok" | "error", parsed: number, matched: number, time: string): string {
  if (status === "error") return "Couldn't check CDC right now.";
  if (parsed === 0) return "No notices could be read from CDC's page. Check it yourself.";
  if (matched === 0) return `No current CDC notice names a food in this item, as of ${time}`;
  return matched === 1
    ? "A current CDC outbreak notice names a food in this item"
    : `${matched} current CDC outbreak notices name a food in this item`;
}

/** Fetch and read CDC's page. Throws Error("unreachable") on any failure. */
export async function cdcNotices(fetchImpl: typeof fetch = fetch, now: Date = new Date()): Promise<Notice[]> {
  let res: Response;
  try {
    res = await fetchImpl(CDC_PAGE, { headers: { Accept: "text/html" }, signal: AbortSignal.timeout(8000) });
  } catch {
    throw new Error("unreachable");
  }
  if (!res.ok) throw new Error("unreachable");
  let html: string;
  try {
    html = await res.text();
  } catch {
    throw new Error("unreachable");
  }
  return parseCdcNotices(html, now);
}
