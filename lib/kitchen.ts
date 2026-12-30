/*
 * Saved foods: products saved on this phone, so they can be checked again without scanning them again.
 * The list lives in the browser. The only things that ever leave are each item's brand, name and barcode, sent to this site
 * to be matched against the recall lists, and never kept there.
 */
import { KITCHEN_MAX } from "@/lib/limits";
import { normalizeCode } from "@/lib/product";
import { ingredientsChecked, resultState } from "@/lib/result-state";
import type { RecallHit, SourceName, SourceResult } from "@/lib/recalls/match";
import { norm } from "@/lib/rules/engine";
import type { ItemResult, Profile, Rule } from "@/lib/rules/types";
import { productResult } from "@/lib/scan-apply";

export const KITCHEN_KEY = "fs.kitchen";
export { KITCHEN_MAX };

const BRAND_MAX = 120;
const NAME_MAX = 160;
const TEXT_MAX = 4000;

export interface KitchenItem {
  /** The brand and name, folded. Saving the same product again updates it. */
  id: string;
  brand: string;
  name: string;
  /** The ingredient list and label statements, as they were when saved. */
  text: string;
  savedAt: string;
  /** Rules the product's Open Food Facts categories pointed at, when it came from a barcode. */
  tagged?: { concept: string; name: string }[];
  /** The text is label wording from a photo that showed no ingredient list. Such an item is never "No flags found". */
  noList?: true;
  /** The barcode, when it was saved from one. A recall that prints it is matched on it. */
  code?: string;
}

export interface KitchenProduct {
  brand: string;
  name: string;
  text: string;
  tagged?: { concept: string; name: string }[];
  /** True when a photo read came back without an ingredient list, so the text isn't one. */
  noList?: boolean;
  code?: string;
}

const tidy = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const kitchenId = (brand: string, name: string) => norm(brand).trim() + "|" + norm(name).trim();

function store(): Storage | null {
  try {
    return (globalThis as { localStorage?: Storage }).localStorage ?? null;
  } catch {
    return null;
  }
}

/** The saved list exactly as stored, or "" when there is none or the store is blocked. A page compares this to notice a change. */
export function kitchenSnapshot(): string {
  try {
    return store()?.getItem(KITCHEN_KEY) ?? "";
  } catch {
    return "";
  }
}

/** Read a stored list. Anything that isn't a named product is dropped, and every field and the list itself are capped. */
export function parseKitchen(raw: string): KitchenItem[] {
  let list: unknown;
  try {
    list = raw ? JSON.parse(raw) : null;
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  const out: KitchenItem[] = [];
  const seen = new Set<string>();
  for (const v of list) {
    if (!v || typeof v !== "object") continue;
    const o = v as Record<string, unknown>;
    const brand = tidy(o.brand, BRAND_MAX);
    const name = tidy(o.name, NAME_MAX);
    if (!brand && !name) continue;
    const id = kitchenId(brand, name);
    if (seen.has(id)) continue;
    seen.add(id);
    const code = typeof o.code === "string" ? normalizeCode(o.code) : null;
    const tagged = Array.isArray(o.tagged)
      ? o.tagged
          .filter((t): t is { concept: string; name: string } => !!t && typeof t === "object" && typeof (t as { concept?: unknown }).concept === "string" && typeof (t as { name?: unknown }).name === "string")
          .slice(0, 12)
          .map((t) => ({ concept: t.concept.slice(0, 40), name: t.name.slice(0, 120) }))
      : [];
    out.push({
      id,
      brand,
      name,
      text: typeof o.text === "string" ? o.text.trim().slice(0, TEXT_MAX) : "",
      savedAt: typeof o.savedAt === "string" ? o.savedAt.slice(0, 40) : "",
      ...(tagged.length ? { tagged } : {}),
      ...(o.noList === true ? { noList: true as const } : {}),
      ...(code ? { code } : {}),
    });
    if (out.length >= KITCHEN_MAX) break;
  }
  return out;
}

export function loadKitchen(): KitchenItem[] {
  return parseKitchen(kitchenSnapshot());
}

/** Store the list. False when the phone didn't keep it: storage is full, blocked or missing. The scanner works without the list. */
export function saveKitchen(items: KitchenItem[]): boolean {
  try {
    const s = store();
    if (!s) return false;
    s.setItem(KITCHEN_KEY, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

/**
 * Add a product, newest first. One already on the list is updated in place of being listed twice.
 * "unnamed": nothing to call it, so it can't be saved. "full": the list is at its limit and this one is new.
 */
export function addToKitchen(items: KitchenItem[], product: KitchenProduct, now: string): { items: KitchenItem[]; outcome: "added" | "updated" | "unnamed" | "full" } {
  const made = makeItem(product, now);
  if (!made) return { items, outcome: "unnamed" };
  const had = items.find((i) => i.id === made.id);
  // The same food typed in, or read from a photo, brings no barcode. The one it was saved with still stands.
  if (had?.code && !made.code) made.code = had.code;
  if (!had && items.length >= KITCHEN_MAX) return { items, outcome: "full" };
  return { items: [made, ...items.filter((i) => i.id !== made.id)], outcome: had ? "updated" : "added" };
}

/** The item a product would be saved as, with the same trimming and caps as a stored one. Nothing to call it: no item. */
function makeItem(product: KitchenProduct, now: string): KitchenItem | undefined {
  return parseKitchen(JSON.stringify([{ ...product, noList: product.noList === true, savedAt: now }]))[0];
}

export function removeFromKitchen(items: KitchenItem[], id: string): KitchenItem[] {
  return items.filter((i) => i.id !== id);
}

/** Put a removed item back where it was. One that is already back, or a list that has since filled, is left alone. */
export function restoreToKitchen(items: KitchenItem[], item: KitchenItem, index: number): KitchenItem[] {
  if (items.some((i) => i.id === item.id) || items.length >= KITCHEN_MAX) return items;
  const at = Math.max(0, Math.min(index, items.length));
  return [...items.slice(0, at), item, ...items.slice(at)];
}

/**
 * Whether the product on screen is on the list. "same": saved exactly as it is now. "differs": saved, but with
 * other label text, so saving again would update it. "unnamed": nothing to call it, so it can't be saved.
 */
export function kitchenState(items: KitchenItem[], product: KitchenProduct): "absent" | "same" | "differs" | "unnamed" {
  const made = makeItem(product, "");
  if (!made) return "unnamed";
  const saved = items.find((i) => i.id === made.id);
  if (!saved) return "absent";
  const same = saved.text === made.text && (!made.code || saved.code === made.code) && !!saved.noList === !!made.noList && JSON.stringify(saved.tagged || []) === JSON.stringify(made.tagged || []);
  return same ? "same" : "differs";
}

/**
 * What the recall lists said about one saved item. "vague": too little of a name to match anything, so it wasn't checked.
 * `kept` names a list that couldn't be read this time and whose answer, a possible match, is carried over from an earlier check.
 */
export type KitchenRecall = { status: "ok"; results: SourceResult[]; kept?: SourceName[] } | { status: "vague" } | { status: "error" };

export interface KitchenCheck {
  checkedAt: string;
  byId: Record<string, KitchenRecall>;
}

export type KitchenRecalls = { status: "idle" } | { status: "loading" } | ({ status: "done" } & KitchenCheck);

const SOURCES: SourceName[] = ["FDA", "USDA"];

/**
 * The newest check, with one thing carried over from the one before: a possible match from a list that couldn't be read
 * this time. A match shown once must not vanish because of an outage. It goes when that list is read again and no longer has it.
 */
export function mergeRecalls(prev: KitchenCheck | null, next: KitchenCheck): KitchenCheck {
  if (!prev) return next;
  const byId: Record<string, KitchenRecall> = {};
  for (const [id, now] of Object.entries(next.byId)) {
    const was = prev.byId[id];
    byId[id] = now;
    if (now.status === "vague" || !was || was.status !== "ok") continue;
    const kept: SourceName[] = [];
    const results = SOURCES.map((source): SourceResult => {
      const nowS = now.status === "ok" ? now.results.find((r) => r.source === source) : undefined;
      if (nowS && nowS.status === "ok") return nowS;
      const wasS = was.results.find((r) => r.source === source);
      if (wasS && wasS.status === "ok" && wasS.hits.some((h) => h.near)) {
        kept.push(source);
        return wasS;
      }
      return { source, status: "error" };
    });
    if (kept.length) byId[id] = { status: "ok", results, kept };
  }
  return { checkedAt: next.checkedAt, byId };
}

/** The close matches for one item: records that look like this product, not just its brand. */
export function nearHits(recall: KitchenRecall | undefined): RecallHit[] {
  if (!recall || recall.status !== "ok") return [];
  return recall.results.flatMap((r) => (r.status === "ok" ? r.hits.filter((h) => h.near) : []));
}

export type KitchenGroup = "recall" | "avoid" | "check" | "none" | "unchecked";

export const KITCHEN_GROUPS: { id: KitchenGroup; title: string }[] = [
  { id: "recall", title: "Possible recall match" },
  { id: "avoid", title: "Avoid" },
  { id: "check", title: "Ask or check first" },
  { id: "none", title: "No flags found" },
  { id: "unchecked", title: "Not checked: no ingredients on file" },
];

export interface KitchenRow {
  item: KitchenItem;
  result: ItemResult;
  recall: KitchenRecall | undefined;
  group: KitchenGroup;
  /** False when no ingredient list is on file, so any flags come from the name or the product's category alone. */
  listed: boolean;
}

/**
 * The list as it is shown. Flags are worked out now, from today's answers and today's rules, so a changed medication
 * changes the list. A possible recall match comes first whatever its flags are. Within a group the saved order stands.
 */
export function kitchenRows(items: KitchenItem[], rules: Rule[], profile: Profile, recalls: KitchenRecalls): KitchenRow[] {
  const rows = items.map((item): KitchenRow => {
    const result = productResult({ brand: item.brand, name: item.name, text: item.text }, rules, profile, item.tagged || []);
    const recall = recalls.status === "done" ? (recalls.byId[item.id] ?? { status: "error" }) : undefined;
    const state = resultState("product", result.name, item.text, result.flags.length, !item.noList);
    const group: KitchenGroup = nearHits(recall).length
      ? "recall"
      : result.verdict === "avoid"
        ? "avoid"
        : result.verdict === "check"
          ? "check"
          : state === "no_flags"
            ? "none"
            : "unchecked";
    return { item, result, recall, group, listed: ingredientsChecked(item.text, !item.noList) };
  });
  const order = KITCHEN_GROUPS.map((g) => g.id);
  return rows
    .map((row, i) => ({ row, i }))
    .sort((a, b) => order.indexOf(a.row.group) - order.indexOf(b.row.group) || a.i - b.i)
    .map((x) => x.row);
}

export interface KitchenHeadline {
  kind: "loading" | "match" | "none" | "partial" | "error" | "vague";
  text: string;
  /** True when a list couldn't be read this time, so trying again could tell more. */
  incomplete: boolean;
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/**
 * The one line about recalls for the whole list. An outage is never worded as nothing found, a match is never worded
 * as certain, and every answer says when the lists were checked.
 */
export function kitchenHeadline(items: KitchenItem[], recalls: KitchenRecalls, time: string): KitchenHeadline {
  const n = items.length;
  const one = n === 1;
  const yours = one ? "your saved item" : `your ${n} saved items`;
  if (recalls.status !== "done") return { kind: "loading", incomplete: false, text: `Checking FDA and USDA recall lists for ${yours}.` };

  const each = items.map((i) => recalls.byId[i.id] ?? ({ status: "error" } as KitchenRecall));
  const vague = each.filter((r) => r.status === "vague").length;
  const checked = each.flatMap((r) => (r.status === "ok" ? [r] : []));
  const matches = checked.filter((r) => nearHits(r).length > 0).length;
  // A source counts as down when any item's answer from it failed, and as checked when any item got an answer from it.
  // A kept answer is from an earlier check, so its list counts as not checked this time.
  const sources = SOURCES.map((source) => ({
    source,
    ok: checked.some((r) => !r.kept?.includes(source) && r.results.some((s) => s.source === source && s.status === "ok")),
    down: each.some((r) => r.status === "error" || (r.status === "ok" && (!!r.kept?.includes(source) || r.results.some((s) => s.source === source && s.status === "error")))),
  }));
  const down = sources.filter((s) => s.down).map((s) => s.source);
  const up = sources.filter((s) => s.ok).map((s) => s.source);
  const incomplete = down.length > 0;
  const couldnt = incomplete ? ` Couldn't check ${down.join(" or ")} right now.` : "";
  const unchecked = vague
    ? ` ${vague} ${plural(vague, "item has", "items have")} too little of a name to match a recall, so ${plural(vague, "it wasn't", "they weren't")} checked.`
    : "";

  if (matches) {
    // With nothing read this time, every match shown is a kept one, so no time of check is claimed for it.
    const when = up.length ? ` as of ${time}` : ", from an earlier check";
    return { kind: "match", incomplete, text: `Possible recall match on ${one ? yours : `${matches} of ${yours}`}${when}.${couldnt}${unchecked}` };
  }
  if (vague === n) {
    return { kind: "vague", incomplete: false, text: `${one ? "Your saved item has" : `Each of ${yours} has`} too little of a name to match a recall, so nothing was checked.` };
  }
  if (!up.length) {
    return { kind: "error", incomplete: true, text: `Couldn't check FDA or USDA right now. ${one ? "Your saved item hasn't" : "Your saved items haven't"} been rechecked.` };
  }
  const whose = vague ? `${n - vague} of your saved items` : yours;
  if (incomplete) return { kind: "partial", incomplete, text: `No match found in the ${up.join(" or ")} list for ${whose} as of ${time}.${couldnt}${unchecked}` };
  return { kind: "none", incomplete, text: `No match found for ${whose} in FDA or USDA lists as of ${time}.${unchecked}` };
}

/** Which of the page's strip looks a headline takes. Only a possible match is loud; an outage is marked, and the rest stay quiet. */
export function kitchenStripKind(kind: KitchenHeadline["kind"]): "match" | "partial" | "error" | "none" {
  return kind === "match" || kind === "partial" || kind === "error" ? kind : "none";
}

/** What the scanner says after Save is tapped. "failed": the phone didn't keep the list. */
export function kitchenSaveMessage(outcome: "added" | "updated" | "unnamed" | "full" | "failed"): string {
  if (outcome === "added") return "Saved. It is checked for recalls each time you open the app.";
  if (outcome === "updated") return "Updated the saved copy.";
  if (outcome === "full") return `Saved foods is full at ${KITCHEN_MAX} items. Remove one to save this.`;
  if (outcome === "failed") return "Couldn't save on this phone. Its storage is full or switched off.";
  return "Add a brand or a name first, so the item can be told apart.";
}
