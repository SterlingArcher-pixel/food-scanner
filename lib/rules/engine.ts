/* Rule engine. Ported from the Claude demo page; behavior must stay identical. No DOM, no network. */
import { INFER, MEDS, RULES, SRC } from "./data";
import type { Evidence, Flag, Item, ItemResult, Level, MedId, Mode, Profile, Rule, Source } from "./types";

function nfc(s: unknown): string {
  return String(s == null ? "" : s).normalize("NFC");
}

export function norm(s: unknown): string {
  return nfc(s)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019]/g, "'");
}

function escRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const termCache = new WeakMap<Rule, RegExp[]>();
function termRes(rule: Rule): RegExp[] {
  let res = termCache.get(rule);
  if (!res) {
    res = rule.terms.map(
      (t) => new RegExp("(^|[^a-z])(" + escRe(norm(t)).replace(/[ -]/g, "[ -]?") + "(?:e?s)?)(?![a-z])", "g"),
    );
    termCache.set(rule, res);
  }
  return res;
}

interface Hit {
  i: number;
  len: number;
}

function findAll(text: string, rule: Rule): Hit[] {
  const hits: Hit[] = [];
  const res = termRes(rule);
  for (let k = 0; k < res.length; k++) {
    const re = res[k];
    const own = rule.termNotBefore && rule.termNotBefore[rule.terms[k]];
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      const i = m.index + m[1].length;
      const len = m[2].length;
      const before = text.slice(Math.max(0, i - 18), i);
      const after = text.slice(i + len, i + len + 14);
      if (re.lastIndex === m.index) re.lastIndex++;
      if (/(?:^|[^a-z])(?:no|without|free of|free from|hold the)\s+$/.test(before)) continue;
      if (/^[ -]free(?![a-z])/.test(after)) continue;
      if (rule.notAfter && rule.notAfter.test(before)) continue;
      if (rule.notBefore && rule.notBefore.test(after)) continue;
      if (own && own.test(after)) continue;
      hits.push({ i, len });
    }
  }
  hits.sort((a, b) => a.i - b.i);
  return hits;
}

/** Words that mark an ingredient list as a supplement label rather than a food. Takes normalized text. */
const SUPPLEMENT_TEXT =
  /other ingredients|supplement facts|(?:^|[^a-z])(?:capsules?|softgels?|tablets?|caplets?|gumm(?:y|ies)|tinctures?|lozenges?)(?:[^a-z]|$)|\d\s?(?:mg|mcg)(?:[^a-z]|$)|standardi[sz]ed|curcuminoids?|bioperine|piperine/;

/** True when the match at i is in the first item of an ingredient list: nothing but words before it. */
function firstItem(text: string, i: number): boolean {
  return !/[,;]/.test(text.slice(0, i).replace(/^.*ingredients?\s*:\s*/, ""));
}

function segment(orig: string, i: number, len: number): string {
  const stop = /[,;()\[\]\n:.]/;
  let a = i;
  let b = i + len;
  while (a > 0 && !stop.test(orig[a - 1])) a--;
  while (b < orig.length && !stop.test(orig[b])) b++;
  const s = orig.slice(a, b).trim();
  return s.length > 70 || !s ? orig.slice(i, i + len) : s;
}

export function parseTeam(t: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of String(t || "").split(/[\n,;]+/)) {
    const s = raw.replace(/^[\s\-*\u2022\d.)]+/, "").trim().slice(0, 40);
    const k = norm(s);
    if (k.length < 3 || seen.has(k)) continue;
    seen.add(k);
    out.push(s);
    if (out.length >= 40) break;
  }
  return out;
}

export function teamRules(t: string): Rule[] {
  return parseTeam(t).map((s) => ({
    id: "team:" + norm(s),
    kind: "team",
    label: s.charAt(0).toUpperCase() + s.slice(1),
    action: "avoid",
    terms: [s],
    why: "On the avoid list you entered from your care team.",
    ask: "Does this contain " + s + "?",
    src: ["team"],
    ai: s,
  }));
}

/** Extended-release tacrolimus is still tacrolimus, so every tacrolimus rule and source applies to it. */
function has(meds: MedId[], id: MedId): boolean {
  return meds.includes(id) || (id === "tac" && meds.includes("tacxr"));
}

export function applies(rule: Rule, meds: MedId[]): boolean {
  if (rule.unless && rule.unless.some((m) => has(meds, m))) return false;
  return !rule.meds || rule.meds.some((m) => has(meds, m));
}

/** Every rule, on or off for this profile. For the rules table. */
export function allRules(p: Profile): Rule[] {
  return RULES.concat(teamRules(p.team));
}

export function activeRules(p: Profile): Rule[] {
  return RULES.filter((r) => applies(r, p.meds)).concat(teamRules(p.team));
}

/** The name a food goes by outside the rule list: its own id, or the id of the rule it shares the food with. */
const concept = (r: Rule): string => r.sameAs || r.id;

/**
 * The built-in ingredient vocabulary sent to Claude. Never filtered by, or extended from, the profile.
 * A food that two rules cover is listed once, so Claude's answer reaches whichever of them is on.
 */
export function builtInConcepts(): { id: string; ai: string }[] {
  return RULES.filter((r) => !r.sameAs).map((r) => ({ id: r.id, ai: r.ai }));
}

function medNames(rule: Rule, meds: MedId[]): string {
  const n = MEDS.filter((m) => rule.meds && rule.meds.includes(m.id) && has(meds, m.id)).map((m) =>
    m.name.toLowerCase(),
  );
  return n.length ? n.join(" or ") : "this medication";
}

function sourcesFor(rule: Rule, meds: MedId[]): Source[] {
  const ids = rule.src.filter((k) => {
    const only = SRC[k].only;
    return !only || only.some((m) => has(meds, m));
  });
  return ids.map((k) => SRC[k]);
}

/** How many dishes or drinks one typical-recipe line names: its alternatives at the top level. A group counts once, so this never overcounts. */
function alternatives(pattern: string): number {
  let depth = 0;
  let n = 1;
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "\\") i++;
    else if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === "|" && depth === 0) n++;
  }
  return n;
}

/**
 * What the rules that are on for this person look for: food and ingredient names, dishes and drinks known by their
 * usual recipe, and the sources behind them. A care-team entry is the person's own, so it is counted apart and
 * never as a name or a source.
 */
export function coverage(rules: Rule[], meds: MedId[]): { names: number; dishes: number; sources: number; team: number } {
  const builtIn = rules.filter((r) => r.kind !== "team");
  const foods = new Set(builtIn.map(concept));
  return {
    names: new Set(builtIn.flatMap((r) => r.terms.map(norm))).size,
    dishes: INFER.filter((x) => foods.has(x.id)).reduce((n, x) => n + alternatives(x.re.source), 0),
    sources: new Set(builtIn.flatMap((r) => sourcesFor(r, meds).map((s) => s.short))).size,
    team: rules.length - builtIn.length,
  };
}

export function parseMenu(t: string): Item[] {
  return String(t || "")
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 60)
    .map((l) => {
      const m = l.match(/^(.*?)(?:\s+[-\u2013\u2014|]\s+|:\s+|\s{2,})(.+)$/);
      let name = m ? m[1] : l;
      const text = m ? m[2] : "";
      name = name.replace(/^[\d.)\-*\u2022\s]+/, "").trim() || l;
      return { name, text };
    });
}

export const STATEMENT_LABELS: Record<string, string> = {
  unpast: "Unpasteurized or raw",
  past: "Pasteurized",
  cold: "Keep refrigerated",
  shelf: "Shelf-stable",
  cookfirst: "Cook before eating",
  cooked: "Fully cooked or ready to eat",
  eatraw: "Safe to eat raw",
};

/** Statements printed on a package that change how a flag should be read. Product mode only. Takes normalized text. */
export function labelStatements(t: string): Record<string, true> {
  const s: Record<string, true> = {};
  if (/unpasteuri[sz]ed|not pasteuri[sz]ed|non[- ]?pasteuri[sz]ed|raw milk|lait cru|leche cruda/.test(t)) s.unpast = true;
  else if (/(^|[^a-z])pasteuri[sz]ed/.test(t)) s.past = true;
  if (/(keep|store) refrigerated(?! after opening)|must be refrigerated(?! after opening)|keep cold/.test(t)) s.cold = true;
  if (/shelf[- ]stable|refrigerated? after opening|no refrigeration|(^|[^a-z])canned/.test(t)) s.shelf = true;
  if (/cook thoroughly|cook before eating|must be cooked|do not eat raw|not ready[- ]to[- ]eat|bake before/.test(t))
    s.cookfirst = true;
  else if (/fully cooked|ready[- ]to[- ]eat|pre-?cooked/.test(t)) s.cooked = true;
  if (/safe to eat raw|edible cookie dough|heat[- ]treated flour/.test(t)) s.eatraw = true;
  return s;
}

type Adjust = { level?: Level; note?: string; drop?: string } | null;
const LABEL_ADJUST: Record<string, (s: Record<string, true>) => Adjust> = {
  smoked_fish: (s) =>
    s.cold
      ? { note: "The label says to keep it refrigerated, so this is the refrigerated kind." }
      : s.shelf
        ? {
            level: "check",
            note: "The label points to a shelf-stable product, which is CDC's safer choice. Check that it wasn't sold from the refrigerator case.",
          }
        : null,
  pate: (s) =>
    s.cold
      ? { level: "avoid", note: "The label says to keep it refrigerated, so this is the refrigerated kind." }
      : s.shelf
        ? { note: "The label points to a shelf-stable product, which is CDC's safer choice." }
        : null,
  deli_meat: (s) =>
    s.cooked
      ? {
          note: "Fully cooked or ready to eat on the label doesn't change this. CDC's safer choice is still to reheat it until steaming hot.",
        }
      : null,
  soft_cheese: (s) =>
    s.past ? { note: "The label says pasteurized. CDC's safer choice also has it heated until steaming hot." } : null,
  queso_fresco: (s) =>
    s.past ? { note: "The label says pasteurized, but CDC lists this type as riskier either way." } : null,
  raw_dough: (s) =>
    s.eatraw
      ? {
          drop: "The label says it's safe to eat raw or made with heat-treated flour, so the raw dough flag was dropped.",
        }
      : s.cookfirst
        ? { note: "The label says to cook it before eating." }
        : null,
};

export function checkItem(item: Item, rules: Rule[], prof: Profile, mode: Mode): ItemResult {
  const name = nfc(item.name);
  const text = nfc(item.text);
  const nName = norm(name);
  const nText = norm(text);
  const all = nName + " | " + nText;
  const flags: Flag[] = [];
  const notes: string[] = [];
  const st = mode === "product" ? labelStatements(all) : {};
  // Where each flag's words sit, so a handout flag can step aside for the reader's own care-team entry on the same words.
  const spots = new Map<Flag, { inText: boolean; i: number; end: number }>();

  for (const r of rules) {
    let ev: Evidence | null = null;
    let matched = "";
    let inferWhy = "";
    let level: Level = r.action;
    let labelNote = "";
    let spot: { inText: boolean; i: number; end: number } | null = null;

    // A rule about amount reads printed words only on a package, and there only where the food is the main ingredient.
    const dose = r.doseOnly;
    const onPackage = !!dose && mode === "product";
    const mainByName =
      onPackage &&
      ((dose.supplements !== false && SUPPLEMENT_TEXT.test(all)) ||
        (dose.name ? dose.name.test(nName) : findAll(nName, r).length > 0) ||
        !!(dose.anywhere && dose.anywhere.test(all)));
    // On a menu or a plate such a rule reads only its typical-recipe lines, unless it says printed words count there.
    const inferOnly = !!dose && mode !== "product" && dose.menu !== "terms";
    const ht = inferOnly ? [] : findAll(nText, r).filter((h) => !onPackage || mainByName || firstItem(nText, h.i));
    if (ht.length) {
      ev = mode === "product" ? "label" : mode === "meal" ? "dish" : "menu";
      matched = segment(text, ht[0].i, ht[0].len);
      spot = { inText: true, i: ht[0].i, end: ht[0].i + ht[0].len };
    } else {
      const hn = inferOnly || (onPackage && !mainByName) ? [] : findAll(nName, r);
      if (hn.length) {
        ev = mode === "product" ? "name" : mode === "meal" ? "dish" : "menu";
        matched = name.slice(hn[0].i, hn[0].i + hn[0].len);
        spot = { inText: false, i: hn[0].i, end: hn[0].i + hn[0].len };
      }
    }
    if (!ev && mode === "meal" && !inferOnly) {
      // Nothing in the dish's name says it, but the photo reader named it on the plate. A sure sighting counts as found.
      // One the reader couldn't settle, sprouts or microgreens, becomes a question and never more than that.
      const sightings = (item.seen || []).filter((s) => s && s.concept === concept(r));
      const sighting = sightings.find((s) => s.sure) || sightings[0];
      if (sighting) {
        ev = sighting.sure ? "seen" : "unsure";
        matched = String(sighting.what || "").slice(0, 80);
        if (!sighting.sure) level = "ask";
      }
    }
    if (!ev && mode === "product") {
      // Nothing on the product itself says it, but volunteers filed it under a category that does.
      const tag = (item.tagged || []).find((t) => t && t.concept === concept(r));
      if (tag) {
        ev = "category";
        matched = tag.name;
      }
    }
    if (mode !== "product" && (!ev || ev === "seen" || ev === "unsure")) {
      const inf = INFER.find((x) => x.id === concept(r) && x.re.test(all) && !(x.not && x.not.test(all)));
      const hint = inferOnly ? undefined : (item.hints || []).find((h) => h && h.concept === concept(r));
      const reason = inf ? inf.why : hint ? String(hint.why || "").slice(0, 200) : "";
      if (ev === "seen") {
        // Plainly on the plate already. The usual recipe's reason is kept beside it, because it says what a photo can't.
        inferWhy = reason;
      } else if (inf || hint) {
        // Also what stands when the photo only showed a look-alike: the recipe says more than "could be".
        ev = inf ? "typical" : "ai";
        matched = "";
        inferWhy = reason;
        level = "ask";
      }
    }
    if (!ev) continue;

    const adjust = mode === "product" ? LABEL_ADJUST[r.id] : undefined;
    if (adjust) {
      const adj = adjust(st);
      if (adj && adj.drop) {
        notes.push(adj.drop);
        continue;
      }
      if (adj) {
        if (adj.level) level = adj.level;
        labelNote = adj.note || "";
      }
    }

    const flag: Flag = {
      rule: r,
      level,
      evidence: ev,
      matched,
      inferWhy,
      why: r.why.replace("{med}", medNames(r, prof.meds)),
      labelNote,
      safer: r.safer || "",
      swapNote: r.swapNote || "",
      ask: mode !== "product" && r.ask ? r.ask : "",
      sources: sourcesFor(r, prof.meds),
    };
    flags.push(flag);
    if (spot) spots.set(flag, spot);
  }

  // A handout flag says "ask your team". When the reader's own team list already names the same words, their answer is in:
  // keep the team's Avoid card and drop the handout one. Flags an FDA label or CDC is behind are never dropped this way.
  const teamSpots = flags.filter((f) => f.rule.kind === "team").map((f) => spots.get(f));
  const shown = flags.filter((f) => {
    const s = f.rule.handout ? spots.get(f) : undefined;
    return !s || !teamSpots.some((t) => t && t.inText === s.inText && t.i < s.end && s.i < t.end);
  });
  flags.length = 0;
  flags.push(...shown);

  const rank: Record<Level, number> = { avoid: 0, check: 1, ask: 1 };
  flags.sort((a, b) => rank[a.level] - rank[b.level]);
  return {
    name,
    text,
    flags,
    notes,
    statements: Object.keys(st).map((k) => STATEMENT_LABELS[k]),
    verdict: flags.some((f) => f.level === "avoid") ? "avoid" : flags.length ? "check" : "none",
  };
}
