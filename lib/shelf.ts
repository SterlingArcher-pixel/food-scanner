import type { KitchenRow } from "@/lib/kitchen";
import { NEVER_SAFE, savedNoListNote } from "@/lib/result-state";

/** How many tags fit along the shelf edges of the picture: three to a shelf. */
export const SHELF_TAGS = 9;

export type TagKind = KitchenRow["group"];

/** The id of a saved food's card in the list under the picture, by its place in the rows. A tag leads to it. */
export const cardId = (i: number): string => `saved-${i}`;

/** One saved food as a tag on a shelf edge. */
export interface ShelfTag {
  id: string;
  /** The id of its card in the list. */
  card: string;
  name: string;
  /** What fits on a tag: the product's own name, without its brand when it has both. */
  short: string;
  kind: TagKind;
  /** The answer in a word or two. It is always written out, so nothing rests on color. */
  word: string;
  /** What a tap on the tag says: the first reason, or what "no flags" does and doesn't mean. */
  why: string;
}

const WORD: Record<TagKind, string> = {
  recall: "Possible recall",
  avoid: "Avoid",
  check: "Ask or check",
  none: "No flags found",
  unchecked: "Not checked",
};

function why(row: KitchenRow): string {
  if (row.group === "recall") return "A recall names something like this. Compare the lot codes and dates with your package.";
  const [first, ...rest] = row.result.flags;
  if (first) {
    const others = rest.length ? ` ${rest.length} more ${rest.length === 1 ? "reason is" : "reasons are"} in the list below.` : "";
    return `${first.rule.label}. ${row.listed ? "" : savedNoListNote(row.result.flags.map((f) => f.evidence)) + " "}${first.why}${others}`;
  }
  return row.group === "none" ? NEVER_SAFE : "No ingredients on file, so it wasn't checked. Scan it again and photograph the ingredient list.";
}

/**
 * The saved list as tags. The rows arrive with what matters most first, so a full kitchen leaves out the quietest ones,
 * and `more` says how many. They are all in the list under the picture.
 */
export function shelfTags(rows: KitchenRow[]): { tags: ShelfTag[]; more: number } {
  const tags = rows.slice(0, SHELF_TAGS).map((row, i) => ({ id: row.item.id, card: cardId(i), name: row.result.name, short: row.item.name || row.result.name, kind: row.group, word: WORD[row.group], why: why(row) }));
  return { tags, more: rows.length - tags.length };
}
