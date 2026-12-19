import { readFileSync } from "node:fs";
import { join } from "node:path";
import { RULES } from "../../lib/rules/data";
import { activeRules, checkItem } from "../../lib/rules/engine";
import type { MedId, Mode, Profile } from "../../lib/rules/types";

/** One real label or menu line, with the answer set before the app was run on it. */
export interface MissItem {
  id: string;
  source: string;
  url: string;
  read: string;
  name: string;
  text: string;
  /** Concepts the app should raise. */
  expect: string[];
  /** Concepts left to a reviewer: not counted either way. */
  review: string[];
  note: string;
  /** A and B are the two halves of the first set. C was read after every fix and never used for tuning. */
  half: "A" | "B" | "C";
  /** Set when the expected answer was changed after the first run, with the reason. */
  changed?: string;
  /** Reviewer calls settled from a source: flag and none moved into the score; context and open stay on the reviewer list. */
  settled?: { concept: string; outcome: "flag" | "none" | "context" | "open"; why: string }[];
  section?: string;
  brand?: string;
  query?: string;
}

export interface Scored {
  item: MissItem;
  kind: "label" | "menu";
  fired: string[];
  caught: string[];
  missed: string[];
  /** Raised, but neither expected nor left to a reviewer. */
  wrong: string[];
}

/** Every medication the app lists, so every rule that could fire is on. */
export const ALL_MEDS: MedId[] = ["tac", "tacxr", "cyc", "sir", "evr", "myc"];

export const CONCEPTS = new Set(RULES.map((r) => r.sameAs || r.id));

const dir = join(__dirname);
export function load(kind: "labels" | "menus"): MissItem[] {
  return JSON.parse(readFileSync(join(dir, kind + ".json"), "utf8")).items;
}

export function score(item: MissItem, kind: "label" | "menu"): Scored {
  const prof: Profile = { meds: ALL_MEDS, team: "" };
  const mode: Mode = kind === "label" ? "product" : "menu";
  const res = checkItem({ name: item.name, text: item.text }, activeRules(prof), prof, mode);
  const fired = [...new Set(res.flags.map((f) => f.rule.sameAs || f.rule.id))].sort();
  return {
    item,
    kind,
    fired,
    caught: item.expect.filter((c) => fired.includes(c)),
    missed: item.expect.filter((c) => !fired.includes(c)),
    wrong: fired.filter((c) => !item.expect.includes(c) && !item.review.includes(c)),
  };
}

export function scoreAll(): Scored[] {
  return [
    ...load("labels").map((i) => score(i, "label")),
    ...load("menus").map((i) => score(i, "menu")),
  ];
}

export interface Totals {
  items: number;
  expected: number;
  caught: number;
  missed: number;
  wrong: number;
  /** Items with nothing expected and nothing wrongly raised. */
  clean: number;
  nothingExpected: number;
}

export function totals(rows: Scored[]): Totals {
  const sum = (f: (s: Scored) => number) => rows.reduce((n, s) => n + f(s), 0);
  const none = rows.filter((s) => s.item.expect.length === 0);
  return {
    items: rows.length,
    expected: sum((s) => s.item.expect.length),
    caught: sum((s) => s.caught.length),
    missed: sum((s) => s.missed.length),
    wrong: sum((s) => s.wrong.length),
    nothingExpected: none.length,
    clean: none.filter((s) => s.wrong.length === 0).length,
  };
}

/** One line per miss or wrong flag, used as the ratchet in baseline.json. */
export function faults(rows: Scored[]): { missed: string[]; wrong: string[] } {
  return {
    missed: rows.flatMap((s) => s.missed.map((c) => `${s.item.id} ${c}`)).sort(),
    wrong: rows.flatMap((s) => s.wrong.map((c) => `${s.item.id} ${c}`)).sort(),
  };
}

export function report(rows: Scored[]): string {
  const line = (t: Totals) =>
    `${t.caught} of ${t.expected} expected flags caught, ${t.missed} missed; ${t.wrong} wrong flags; ` +
    `${t.clean} of ${t.nothingExpected} items with nothing expected came back clean`;
  const out: string[] = ["# Miss test", ""];
  out.push(`All ${rows.length} items: ${line(totals(rows))}.`, "");
  for (const h of ["A", "B", "C"] as const) out.push(`- ${h === "C" ? "Fresh set C" : "Half " + h}: ${line(totals(rows.filter((s) => s.item.half === h)))}.`);
  for (const k of ["label", "menu"] as const) out.push(`- ${k === "label" ? "Labels" : "Menu lines"}: ${line(totals(rows.filter((s) => s.kind === k)))}.`);
  out.push("", "## Missed", "");
  for (const s of rows) for (const c of s.missed) out.push(`- ${s.item.id} (${s.item.half}) **${c}**: ${s.item.name}${s.item.text ? " — " + s.item.text.slice(0, 140) : ""}`);
  out.push("", "## Wrong flags", "");
  for (const s of rows) for (const c of s.wrong) out.push(`- ${s.item.id} (${s.item.half}) **${c}**: ${s.item.name}${s.item.text ? " — " + s.item.text.slice(0, 140) : ""}`);
  out.push("", "## Expected answers changed after the first run", "");
  for (const s of rows) if (s.item.changed) out.push(`- ${s.item.id}: ${s.item.changed}`);
  out.push("", "## Reviewer calls settled", "", "Each call that a source or a standard recipe settles. Flag and none are now scored.", "");
  for (const s of rows)
    for (const t of s.item.settled || [])
      if (t.outcome === "flag" || t.outcome === "none") out.push(`- ${s.item.id} **${t.concept}** → ${t.outcome}: ${s.item.name}. ${t.why}`);
  out.push("", "## For a reviewer", "", "What the app did on each call still left to a reviewer.", "");
  for (const s of rows)
    for (const c of s.item.review) {
      const t = (s.item.settled || []).find((x) => x.concept === c);
      const why = t ? (t.outcome === "context" ? "Needs context: " : "Open: ") + t.why : s.item.note;
      out.push(`- ${s.item.id} **${c}** ${s.fired.includes(c) ? "raised" : "not raised"}: ${s.item.name}${why ? " (" + why + ")" : ""}`);
    }
  return out.join("\n") + "\n";
}
