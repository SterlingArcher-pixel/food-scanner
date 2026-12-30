import { norm } from "@/lib/rules/engine";
import type { Flag } from "@/lib/rules/types";

/** One line of an ingredient list, as it is listed on the answer. */
export interface IngredientLine {
  text: string;
  /** Set when a flag came from this line. A line without one says nothing about it, not that it is fine. */
  level?: Flag["level"];
}

const RANK = { avoid: 3, check: 2, ask: 1 } as const;

/** Splits at commas, semicolons, line breaks and full stops, but not inside brackets: "flavors (lemon, lime)" is one line. */
function split(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = "";
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "(" || c === "[") depth++;
    if (c === ")" || c === "]") depth = Math.max(0, depth - 1);
    const stop = c === "." && (i + 1 === text.length || /\s/.test(text[i + 1]));
    if (c === "\n" || (depth === 0 && (c === "," || c === ";" || stop))) {
      out.push(cur);
      cur = "";
      if (c === "\n") depth = 0;
    } else cur += c;
  }
  return [...out, cur];
}

export function ingredientLines(text: string, flags: Flag[]): IngredientLine[] {
  const words = flags.filter((f) => f.matched).map((f) => ({ level: f.level, m: norm(f.matched).trim() }));
  return split(text)
    .map((s) => s.replace(/^\s*(?:ingredients|contains)\s*:\s*/i, "").replace(/\s+/g, " ").trim())
    .filter((s) => /[a-z0-9]/i.test(s))
    .map((s) => {
      const n = " " + norm(s).trim() + " ";
      const hits = words.filter((w) => w.m && n.includes(w.m)).sort((a, b) => RANK[b.level] - RANK[a.level]);
      return hits.length ? { text: s, level: hits[0].level } : { text: s };
    });
}

/** How many lines show before a long list folds. */
const KEEP = 8;

/** A long list folds after its first lines. A line with a flag is never folded away. */
export function foldLines(lines: IngredientLine[]): { shown: IngredientLine[]; hidden: IngredientLine[] } {
  if (lines.length <= KEEP + 3) return { shown: lines, hidden: [] };
  const keep = (l: IngredientLine, i: number) => i < KEEP || !!l.level;
  return { shown: lines.filter(keep), hidden: lines.filter((l, i) => !keep(l, i)) };
}
