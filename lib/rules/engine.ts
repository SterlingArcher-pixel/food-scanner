/* Rule engine. Ported from the Claude demo page; behavior must stay identical. No DOM, no network. */
import { couldBeGrapefruit, deliPackage, DRESSING_WHY, GRAPEFRUIT_WHY, saidUnderdone, saladDressing, undercooked } from "../food-words";
import { MENU_MAX_LINES } from "../limits";
import { EXTRAS_HEADING, HEADING_DROPS, HEADING_NOT, HEADING_WORDS, HEADINGS, INFER, MEDS, RULES, SRC } from "./data";
import type { Evidence, Flag, Item, ItemResult, Level, MedId, Mode, PlateFood, Profile, Rule, Source, UsualFood } from "./types";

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
      (t) => new RegExp("(^|[^a-z])(" + escRe(norm(t)).replace(/[ -]/g, "[ -]?") + (rule.noPlural?.includes(t) ? "" : "(?:e?s)?") + ")(?![a-z])", "g"),
    );
    termCache.set(rule, res);
  }
  return res;
}

/** How far back a match looks for words that excuse it. Long enough for "non-alcoholic cabernet" before "sauvignon". */
const LOOK_BACK = 32;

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
      const before = text.slice(Math.max(0, i - LOOK_BACK), i);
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

/**
 * The rule a food in a list is about, or undefined. For a list of what a dish holds, not for a dish's own name.
 * A rule about amount is left out: a pinch of turmeric or wine cooked into a stew is not what it is about.
 */
export function ruleForFood(food: { name: string; concept?: string }, rules: Rule[]): Rule | undefined {
  const n = norm(food.name);
  return rules.find((r) => !r.doseOnly && (findAll(n, r).length > 0 || tied(r, food.concept, food.name)));
}

/**
 * Whether a link that the photo reader or a recipe guess made to a rule counts. A rule that rests on a published list
 * of named products is reached only by that list's own words, so there the link counts when what it was made about
 * holds one of them. The reader filed a tea bag tagged "tulsi" under the hospital sheet's herbal products, which
 * doesn't name tulsi (29 December 2026).
 */
function tied(r: Rule, id: string | undefined, about: unknown): boolean {
  return !!id && concept(r) === id && (!r.listed || findAll(norm(String(about || "")), r).length > 0);
}

/** Why an ingredient the dish is commonly made with is worth asking about. */
function usualWhy(u: UsualFood): string {
  const from = u.by === "usda" ? (u.dish ? `USDA's recipe for "${u.dish}" includes ${u.name}.` : `Most of USDA's recipes for this dish include ${u.name}.`) : `This dish is usually made with ${u.name}.`;
  return from + (u.late ? " It's often added after cooking." : "");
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

/** A line of nothing but dashes, stars or dots. It ends the heading above it. */
const DIVIDER = /^[\s\-\u2013\u2014_=*~.\u2022\u00b7]{3,}$/;

/** How long a heading may be. A longer one is cut, here and where a photo's headings are read. */
export const HEADING_MAX = 80;

/** A heading as written, without list marks in front or colons behind. */
export function tidyHeading(s: unknown): string {
  return nfc(s)
    .replace(/\s+/g, " ")
    .replace(/[:\s]+$/, "")
    .replace(/^(?:\d{1,2}[.)]\s+|[-*\u2022]\s*)+/, "")
    .trim()
    .slice(0, HEADING_MAX);
}

/**
 * Every dish in a typed or pasted menu, however long. A line that ends in a colon is a heading, not a dish: the dishes
 * below carry it until the next heading or a divider line. Nothing else is taken for a heading, so no dish goes unchecked.
 */
export function readMenu(t: string): Item[] {
  const dishes: Item[] = [];
  let section = "";
  for (const raw of String(t || "").split(/\n+/)) {
    const l = raw.trim();
    if (!l) continue;
    if (DIVIDER.test(l)) {
      section = "";
      continue;
    }
    if (l.endsWith(":")) {
      section = tidyHeading(l);
      continue;
    }
    const m = l.match(/^(.*?)(?:\s+[-\u2013\u2014|]\s+|:\s+|\s{2,})(.+)$/);
    let name = m ? m[1] : l;
    const text = m ? m[2] : "";
    name = name.replace(/^[\d.)\-*\u2022\s]+/, "").trim() || l;
    dishes.push(section ? { name, text, section } : { name, text });
  }
  return dishes;
}

/** The dishes that get checked: the first MENU_MAX_LINES of them. */
export function parseMenu(t: string): Item[] {
  return readMenu(t).slice(0, MENU_MAX_LINES);
}

/** A heading as the heading patterns read it: lower case, no accents, single spaces, no punctuation at either end. */
function normHeading(section: string): string {
  return norm(section)
    .replace(/\s+/g, " ")
    .replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, "");
}

/** The parts of a heading that names more than one thing: "Cocktails & Mocktails" is two. The slash in "N/A" doesn't split. */
function headingParts(level: string): string[] {
  return level
    .split(/\s*(?:[&+,;|]|(?<!(?:^|[^a-z])n)\/(?!a(?:[^a-z]|$))|(?:^|\s)(?:and|or|plus)(?=\s))\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * A heading can sit under a wider one: "Raw Bar > Oysters". Each level is read by itself, widest first, as its parts.
 * A dish is under every level, so what any one level says holds for it.
 */
function headingLevels(nSection: string): string[][] {
  return nSection
    .split(/\s*>\s*/)
    .map(headingParts)
    .filter((parts) => parts.length > 0);
}

/**
 * What a menu heading says about one rule's food for the dish under it, as the sentence the card shows, or null when it says
 * nothing. The heading is read as if it were printed in front of the dish: its words count, but only ever as a question.
 */
function headingSays(
  r: Rule,
  heading: { section: string; n: string; levels: string[][] },
  dish: { nName: string; all: string },
  /** True for a rule about amount: its printed words don't count on a menu, only a drink made from it does. */
  wordsDontCount: boolean,
): string | null {
  const id = concept(r);
  if (!heading.n || EXTRAS_HEADING.test(heading.n)) return null;
  const out = HEADING_NOT[id];
  if (out && ((out.heading && out.heading.test(heading.n)) || (out.name && out.name.test(dish.nName)) || (out.text && out.text.test(dish.all)))) return null;
  const listed = `It's listed under "${heading.section}".`;

  // The heading and the dish's own words together: "Turkey" under Cold Sandwiches.
  const both = HEADINGS.find(
    (x) => x.id === id && x.heading.test(heading.n) && (!x.line || x.line.test(dish.all)) && !(x.not && x.not.test(dish.all)),
  );
  if (both) return both.why.replace("{heading}", heading.section);

  // The heading alone, when every part of one level names the food. "Beer & Wine" does; "Beer & Burgers" doesn't.
  const words = HEADING_WORDS[id];
  for (const parts of heading.levels) {
    let recipe = "";
    let byWord = false;
    let all = true;
    for (const part of parts) {
      if ((!wordsDontCount && findAll(part, r).length > 0) || (words && words.test(part))) {
        byWord = true;
        continue;
      }
      // A typical-recipe line reads the heading as it would a dish name. Its own exceptions read the dish too: Oysters Rockefeller.
      const inf = INFER.find(
        (x) => x.id === id && x.re.test(part) && !(x.notHeading && x.notHeading.test(part)) && !(x.not && (x.not.test(part) || x.not.test(part + " | " + dish.all))),
      );
      if (!inf) {
        all = false;
        break;
      }
      recipe = recipe || inf.why;
    }
    if (all) return byWord || !recipe ? listed : listed + " " + recipe;
  }
  return null;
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
  if (/unpasteuri[sz]ed|(?:not|n't|never) (?:been |yet (?:been )?)?pasteuri[sz]ed|non[- ]?pasteuri[sz]ed|sin pasteurizar|raw milk|lait cru|leche cruda/.test(t)) s.unpast = true;
  // "Not heat pasteurized" and "not ultra-pasteurized" say what wasn't done, so neither of those words counts as "Pasteurized".
  else if (/(?<!(?:not|n't|never) (?:been )?(?:heat|flash|ultra|cold|thermally)[- ]?)(?<![a-z])pasteuri[sz]ed/.test(t)) s.past = true;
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
  // A heading belongs to a menu. On a package or a plate there is none, whatever was passed in.
  const section = mode === "menu" ? tidyHeading(item.section) : "";
  const nSection = normHeading(section);
  const levels = headingLevels(nSection);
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
    if (!ev && (r.id === "raw_egg" || r.id === "raw_meat")) {
      // "Runny scrambled eggs" and "chicken, pink inside" say it in words that don't sit side by side. A package's ingredient
      // list never does, so there only the name is read.
      const said = saidUnderdone(r.id, mode === "menu" ? all : nName);
      if (said) {
        ev = mode === "product" ? "name" : mode === "meal" ? "dish" : "menu";
        matched = said.words;
        inferWhy = said.why;
        if (said.why) level = "ask";
      }
    }
    if (!ev && mode === "meal" && !inferOnly) {
      // Nothing in the dish's name says it, but the photo reader named it on the plate. A sure sighting counts as found.
      // One the reader couldn't settle, sprouts or microgreens, becomes a question and never more than that.
      const sightings = (item.seen || []).filter((s) => s && tied(r, s.concept, s.what));
      const sighting = sightings.find((s) => s.sure) || sightings[0];
      if (sighting) {
        ev = sighting.sure ? "seen" : "unsure";
        matched = String(sighting.what || "").slice(0, 80);
        if (!sighting.sure) level = "ask";
      }
    }
    if ((!ev || ev === "unsure") && mode === "meal" && !dose) {
      // The reader also lists every food it saw. Matching those here catches a word it didn't tie to a rule, and a food
      // on the care team's list, which the reader is never told.
      const plate = (item.foods || []).filter((f) => findAll(norm(f.name), r).length > 0 || (r.id === "raw_meat" && undercooked(norm(f.name)) !== null) || (r.id === "raw_egg" && saidUnderdone("raw_egg", norm(f.name))?.why === ""));
      // A steak that is pink inside may have been cooked enough, so it is a question even where the reader is sure of the steak.
      const settled = (f: PlateFood) => f.sure && (r.id !== "raw_meat" || undercooked(norm(f.name)) !== "maybe");
      const vague = !ev || (r.id === "raw_meat" && undercooked(norm(matched)) === null);
      const food = plate.find(settled) || (vague ? plate[0] : undefined);
      if (food) {
        ev = settled(food) ? "seen" : "unsure";
        matched = food.name;
        level = ev === "seen" ? r.action : "ask";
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
    if (!ev && mode === "product") {
      // A sandwich from a shop's fridge often has no ingredient list on file, and one that has says only "turkey breast".
      const made = INFER.find((x) => x.package && x.id === concept(r) && x.re.test(nName) && !(x.not && x.not.test(nName)));
      if (made) {
        ev = "typical";
        inferWhy = made.why;
        level = "ask";
      } else if (r.id === "deli_meat" && !st.cookfirst) {
        // The package calls it "Smoked turkey breast", never "deli meat". One that says to cook it first is raw.
        const why = deliPackage(nName, nText);
        if (why) {
          ev = "typical";
          inferWhy = why;
          level = "ask";
        }
      }
    }
    if (mode !== "product" && (!ev || ev === "seen" || ev === "unsure")) {
      const inf = INFER.find((x) => x.id === concept(r) && x.re.test(all) && !(x.not && x.not.test(all)));
      const hint = inferOnly ? undefined : (item.hints || []).find((h) => h && tied(r, h.concept, h.why));
      // What the dish is commonly made with: USDA's recipe first, then Claude's list. A "sometimes" is shown, not flagged.
      const usual = dose ? [] : (item.usual || []).filter((u) => u.often === "usually" && (findAll(norm(u.name), r).length > 0 || tied(r, u.concept, u.name)));
      const made = usual.find((u) => u.by === "usda") || usual[0];
      const reason = inf ? inf.why : made && made.by === "usda" ? usualWhy(made) : hint ? String(hint.why || "").slice(0, 200) : made ? usualWhy(made) : "";
      if (ev === "seen" || (ev === "unsure" && r.id === "raw_meat" && undercooked(norm(matched)) !== null)) {
        // Plainly on the plate already, or meat that looks pink. The usual recipe's reason is kept beside what was seen, because it says what a photo can't.
        inferWhy = inf || hint ? reason : "";
      } else if (inf || hint || made) {
        // Also what stands when the photo only showed a look-alike: the recipe says more than "could be".
        ev = inf ? "typical" : made && made.by === "usda" ? "usda" : "ai";
        matched = "";
        inferWhy = reason;
        level = "ask";
      }
    }
    if (!ev && mode === "meal" && concept(r) === "raw_egg") {
      // Nothing on the plate or in its name says egg, but a creamy dressing on a leafy salad is worth asking about. One the
      // reader saw comes first. One it only says is usual stands in for a bowl it missed.
      const onPlate = (item.foods || []).map((f) => norm(f.name));
      const seen = saladDressing(nName, onPlate, onPlate);
      const usual = saladDressing(nName, onPlate, (item.usual || []).filter((u) => u.often === "usually").map((u) => norm(u.name)));
      if (seen || usual) {
        ev = seen ? "unsure" : "ai";
        matched = seen ? (item.foods || []).find((f) => norm(f.name) === seen)!.name : "";
        inferWhy = seen ? DRESSING_WHY : `This kind of salad usually has a ${usual}. ${DRESSING_WHY}`;
        level = "ask";
      }
    }
    if (!ev && mode === "meal" && concept(r) === "grapefruit") {
      // Nobody named grapefruit, but there is a pink drink or an open slice of citrus. That is a question and never more.
      const maybe = couldBeGrapefruit(nName, item.foods || [], norm);
      if (maybe) {
        ev = "unsure";
        matched = maybe.name;
        inferWhy = GRAPEFRUIT_WHY;
        level = "ask";
      }
    }
    // The one case where a heading takes a flag away, and only when every part of the heading says so.
    const dropped = nSection
      ? HEADING_DROPS.find((x) => {
          if (x.id !== concept(r) || (x.unless && x.unless.test(nSection))) return false;
          if (!levels.some((parts) => parts.every((part) => x.heading.test(part)))) return false;
          if (x.line && !x.line.test(all)) return false;
          if (!x.only) return true;
          // A narrow drop: the flag must rest on printed words, and every one of them must be the word the drop names.
          const words = [...findAll(nText, r).map((h) => nText.slice(h.i, h.i + h.len)), ...findAll(nName, r).map((h) => nName.slice(h.i, h.i + h.len))];
          return ev === "menu" && words.length > 0 && words.every((w) => x.only!.test(w));
        })
      : undefined;
    if (!ev && nSection && !dropped) {
      // Nothing on the dish's own line says it, but the heading it sits under does. That is a question, never more.
      const says = headingSays(r, { section, n: nSection, levels }, { nName, all }, inferOnly);
      if (says) {
        ev = "heading";
        level = "ask";
        inferWhy = says;
      }
    }
    if (!ev) continue;

    // A dropped flag leaves its note on the dish, so a heading that was read wrong can't hide a flag without a trace.
    if (dropped) {
      const note = dropped.note.replace("{heading}", section);
      if (!notes.includes(note)) notes.push(note);
      continue;
    }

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
    ...(section ? { section } : {}),
    flags,
    notes,
    statements: Object.keys(st).map((k) => STATEMENT_LABELS[k]),
    verdict: flags.some((f) => f.level === "avoid") ? "avoid" : flags.length ? "check" : "none",
  };
}
