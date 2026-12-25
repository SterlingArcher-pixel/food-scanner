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
  /**
   * A and B are the two halves of the first set. C was read after every fix of its day and scored once before any tuning.
   * D and E are menus whose headings carry meaning, read on 2026-12-25 with their answers set before the app was run on them.
   * D was read before the general heading rule was written and was used to shape it. E was read after, to test it blind,
   * and its misses were then fixed. F was read last and scored once, to see what the finished rules do on menus they hadn't met.
   */
  half: "A" | "B" | "C" | "D" | "E" | "F";
  /** Set when the expected answer was changed after the first run, with the reason. */
  changed?: string;
  /** Reviewer calls settled from a source: flag and none moved into the score; context and open stay on the reviewer list. */
  settled?: { concept: string; outcome: "flag" | "none" | "context" | "open"; why: string }[];
  /** The heading a menu line was printed under. */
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
  // A menu line is checked the way the app reads it: under the heading it was printed under.
  const res = checkItem({ name: item.name, text: item.text, section: kind === "menu" ? item.section : undefined }, activeRules(prof), prof, mode);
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

/**
 * What each heading set scored the first time the app ran on it, before anything was fixed from it. These never change.
 * Every other number in the report is today's score, which includes each fix made since, so it says nothing about new menus.
 */
export const FIRST_RUNS: { set: "D" | "E" | "F"; lines: number; state: string; caught: number; expected: number; wrong: number }[] = [
  { set: "D", lines: 237, state: "with only the heading rules written before it was read (deli meat, hot dogs, tuna, no-alcohol headings)", caught: 96, expected: 150, wrong: 6 },
  { set: "E", lines: 269, state: "after the general heading rule was written from set D; read blind", caught: 141, expected: 169, wrong: 16 },
  { set: "F", lines: 143, state: "after the fixes from set E; read blind and scored once", caught: 97, expected: 101, wrong: 3 },
];

export function report(rows: Scored[]): string {
  const line = (t: Totals) =>
    `${t.caught} of ${t.expected} expected flags caught, ${t.missed} missed; ${t.wrong} wrong flags; ` +
    `${t.clean} of ${t.nothingExpected} items with nothing expected came back clean`;
  const out: string[] = ["# Miss test", ""];
  out.push(`All ${rows.length} items: ${line(totals(rows))}.`, "");
  const setName = { A: "Half A", B: "Half B", C: "Set C", D: "Set D (menus with headings)", E: "Set E (menus with headings)", F: "Set F (menus with headings)" } as const;
  for (const h of ["A", "B", "C", "D", "E", "F"] as const) out.push(`- ${setName[h]}: ${line(totals(rows.filter((s) => s.item.half === h)))}.`);
  for (const k of ["label", "menu"] as const) out.push(`- ${k === "label" ? "Labels" : "Menu lines"}: ${line(totals(rows.filter((s) => s.kind === k)))}.`);
  out.push("", "## First runs of the heading sets", "", "The scores above are after every fix. These are what each set scored the first time, which is the fair measure.", "");
  for (const f of FIRST_RUNS) out.push(`- Set ${f.set}, ${f.lines} lines, ${f.state}: ${f.caught} of ${f.expected} expected flags caught, ${f.wrong} wrong flags.`);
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
