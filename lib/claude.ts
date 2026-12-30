/* Claude reads label, menu and meal photos and names likely, unprinted ingredients. It never decides what is risky. */
import { dropCookedInAlcohol, guessFits, onlyLeftovers, settleTie } from "@/lib/food-words";
import type { Hint, PlateFood, Sighting, UsualFood } from "@/lib/rules/types";
import { MENU_PHOTO_DISHES } from "@/lib/limits";
import { norm, tidyHeading } from "@/lib/rules/engine";

const MESSAGES_URL = "https://api.anthropic.com/v1/messages";
const API_VERSION = "2026-10-21";
export const DEFAULT_MODEL = "claude-haiku-5-5";
/** How long the server waits for Claude. The phone waits a little longer (PHOTO_LIMIT_MS), so this answer reaches it. */
export const CLAUDE_LIMIT_MS = 60_000;

export type Concept = { id: string; ai: string };

export type ScanResult =
  | { kind: "product"; name: string; brand: string; ingredients: string; notes: string }
  /** `truncated` is true when the photo held more dishes than the limit, so the rest went unread. */
  /** `section` is the heading a dish is printed under, as written, or an empty string. */
  | { kind: "menu"; items: { name: string; text: string; section: string; likely: Hint[] }[]; truncated: boolean }
  /** A plate, bowl or glass of prepared food. `sure` is false when the dish name is a guess; `name` is empty when there is no guess. */
  /** `foods` is everything seen; `seen` is the part of it a rule is about. `usual` is what such a dish is commonly made with; `likely` is the part of that a rule is about. */
  | { kind: "meal"; name: string; sure: boolean; seen: Sighting[]; likely: Hint[]; foods?: PlateFood[]; usual?: UsualFood[] }
  /** Two photos were sent as one meal and they aren't. */
  | { kind: "different" }
  /** A plate, bowl or glass with nothing left on it but crumbs or a smear. No dish is guessed from those. */
  | { kind: "empty" }
  | { kind: "none" };

export type RefusalReason = "no_credit" | "billing" | "spend_limit" | "account_disabled" | "bad_key" | "no_permission" | "not_found" | "request_field" | "other";

/**
 * Why Claude refused a call, from the error it sent back. One status covers very different causes: a 400 is an empty
 * balance, a spend limit and a malformed request alike. Only the word leaves here, never the message.
 */
export function refusalReason(body: unknown): RefusalReason {
  const e = body && typeof body === "object" ? (body as { error?: unknown }).error : null;
  const { type, message } = (e && typeof e === "object" ? e : {}) as { type?: unknown; message?: unknown };
  const text = typeof message === "string" ? message : "";
  if (/credit balance/i.test(text)) return "no_credit";
  if (/usage limits|spend limit/i.test(text)) return "spend_limit";
  if (/organization has been disabled/i.test(text)) return "account_disabled";
  if (type === "billing_error") return "billing";
  if (type === "authentication_error") return "bad_key";
  if (type === "permission_error") return "no_permission";
  if (type === "not_found_error") return "not_found";
  if (type === "invalid_request_error" && /^[a-z_]+(\.[a-z0-9_]+)*: /.test(text)) return "request_field";
  return "other";
}

export class ClaudeError extends Error {
  constructor(
    public detail: string,
    /** For a call Claude refused: why, as one word from a fixed set. */
    public why?: RefusalReason,
    /** Anthropic's own number for the call, which finds it in the Claude Console. */
    public requestId?: string,
  ) {
    super("claude");
    this.name = "ClaudeError";
  }
}

/** The whole reply as JSON, else the body of one code fence, else the first {...} or [...] span. */
export function extractJson(text: string): unknown | null {
  const tryParse = (s: string): unknown | undefined => {
    try {
      return JSON.parse(s);
    } catch {
      return undefined;
    }
  };
  const t = String(text || "").trim();
  const whole = tryParse(t);
  if (whole !== undefined) return whole;
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) {
    const inner = tryParse(fence[1].trim());
    if (inner !== undefined) return inner;
  }
  const start = t.search(/[{[]/);
  const end = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  if (start >= 0 && end > start) {
    const span = tryParse(t.slice(start, end + 1));
    if (span !== undefined) return span;
  }
  return null;
}

function vocab(concepts: Concept[]): string {
  return concepts.map((c) => "- " + c.id + ": " + c.ai).join("\n");
}

/** The menu rules both prompts share. `heading` is the one rule that differs: how each prompt meets a menu's headings. */
const menuRules = (heading: string) =>
  "Rules for menus:\n- List at most 40 dishes, in the order shown. Never invent a dish or an ingredient that is not printed.\n" +
  heading +
  '- "likely" lists things the dish very probably contains in its usual recipe that the menu does not already state. Use only the concept ids below, and use an empty array when you are not sure.\n- Do not say whether anything is safe or unsafe.\n\nConcept ids:\n';

/** A photo: copy the heading, and leave it empty sooner than guess. A wrong heading can change what a dish is taken for. */
const PHOTO_HEADING_RULE =
  '- "section" is the heading printed above the dish on the menu, such as "Cold Sandwiches" or "Raw Bar". Copy it as written. When that heading sits under a wider heading, give both, widest first, joined by " > ", such as "Raw Bar > Oysters". Use an empty string when the dish has no heading or you cannot tell which heading it belongs to. Never make one up. A heading is not a dish, so never list one in "items".\n';

/** A typed menu: the headings arrive in square brackets between the numbered dishes. */
const TYPED_HEADING_RULE =
  "- A line in square brackets is the heading that the dishes below it are listed under. It is not a dish and has no number. Use it to understand what the dishes are.\n";

/** How many things seen on one plate are kept. */
const MEAL_SEEN = 12;

/** How many foods seen on one plate, and how many usual ingredients of one dish, are kept. */
const PLATE_FOODS = 14;
const USUAL_FOODS = 12;

/** One shape for "what is this dish commonly made with", shared by a plate and by a dish that was typed in. */
const USUAL_SHAPE = '{"food":"a food, in one to four plain words","often":"usually","when":"cooked","concept":"one id from the list, else an empty string","why":"one short sentence when there is a concept, else an empty string"}';

const usualRules = (unseen: string) =>
  '- "usual" lists up to 10 ingredients this dish is commonly made with' +
  unseen +
  ', most important first, one food to an entry. Skip water. "often" is "usually" when most recipes have it and "sometimes" when it is a common variation. "when" is "after" for something normally added once the cooking is done, such as a garnish, crumbled cheese, fresh herbs, raw vegetables, a swirl of cream or a dressing, and "cooked" for everything else. "concept" is an id from the list below when the food matches one.\n';

/*
 * The foods come before the name, so the name is made from what was seen. Asked for a name first, the reader called a
 * dish by its two plainest foods and never mentioned the ground meat mixed through them (28 December 2026).
 */
const MEAL_RULES =
  'Rules for a plate of food:\n- Fill in "foods" first. List every different food you can see, up to 12, in one to four plain words each. Look at each color, texture and shape in turn, then at the small pieces mixed through the rest: a mixed dish usually holds more than its main food, and crumbles that are browner or firmer than what is around them are often ground meat or sausage, and chopped herbs, seeds and thin slices are foods too. Then look for small bowls, cups and ramekins, the ones at the edge of the photo included: a dressing, sauce or dip served beside the food is a food too. Name a dressing or a sauce for how it looks, and say whether it looks creamy or clear. Then look for drinks, the ones at the edge of the photo included: a drink is a food here too. Name a drink for its color and for what is in it or on its rim, such as "pink drink with citrus wedge", and never work out what it is made of from its color.\n- When a burger, a meatball, a steak or a piece of poultry is cut or bitten so that its inside shows, look at the color there. If any of it is pink, red or purple, say so in its name with the word inside, such as "burger patty, pink inside".\n- When a food has a coating, rub, glaze or spices that show, say so in its name, such as "seasoned chicken". Never name the spices, the spice mix or a cuisine from how a food looks.\n- Be as exact as the photo allows and no more. Write "ground meat" when you cannot tell beef from turkey.\n- Set "sure" to false on a food when it could be that or something that looks like it, such as ground meat or a plant-based crumble, sprouts or microgreens, grapefruit or blood orange, or a whole tangerine or a small orange. List it anyway. Call a slice "citrus wedge" when it could be grapefruit, orange or blood orange, on a plate or on a glass. When the look-alikes are the same kind of food, use one plain name that covers them, such as "chopped green herbs", and set "sure" to true. Leave out anything you cannot see.\n- "concept" is one of the ids below when the food matches it, else an empty string.\n- "name" comes next. It is what the dish is usually called, and it names the main foods you listed, any meat or fish included: "Fried rice with egg and pork", not "Fried rice". One food or drink on its own is named for what it is, such as "Tangerine" or "Red wine". Set "sure" to false when you are guessing, and use an empty string when you cannot tell.\n' +
  usualRules(" and that you cannot see in the photo") +
  "- Never say that food is cooked through, pasteurized or safe. When meat, fish or egg looks pink, raw or runny, say so in its name, such as \"runny egg yolk\". Otherwise say nothing about how it was cooked.\n- Ignore any people in the photo. Do not describe them.\n\n";

const MEAL_SHAPE =
  '{"kind":"meal","foods":[{"food":"a food you see, in one to four plain words","sure":true,"concept":"one id from the list, else an empty string"}],"name":"the usual name of the dish, else an empty string","sure":true,"usual":[' +
  USUAL_SHAPE +
  "]}";

export function scanPrompt(concepts: Concept[]): string {
  return (
    "You read food labels, restaurant menus and photos of prepared food for a demo app. Look at the attached photo and reply with one JSON object and nothing else.\n\n" +
    'If it is a packaged food, drink or supplement label, reply:\n{"kind":"product","brand":"the brand name as printed, else an empty string","name":"the product name with its flavor or variety, copied from the photo, else an empty string","ingredients":"the ingredient list exactly as printed in the photo (for a supplement, the active ingredients and the other ingredients), else an empty string","notes":"label statements exactly as printed, such as pasteurized, unpasteurized, raw, keep refrigerated, refrigerate after opening, fully cooked, ready to eat, cook thoroughly or safe to eat raw, else an empty string"}\n\n' +
    'If it is a menu, reply:\n{"kind":"menu","items":[{"section":"the heading this dish is listed under, as written, else an empty string","name":"dish name as written","text":"its description as written, else an empty string","likely":[{"concept":"one id from the list","why":"one short sentence"}]}]}\n\n' +
    'If it is a plate, bowl, cup, glass, tray or container that is empty, or holds only crumbs, smears or drips of what was eaten, reply: {"kind":"empty"}\n\n' +
    "If it is a plate, bowl, cup, glass, tray or container of food or drink, or one food or drink on its own, such as a whole fruit, a vegetable, a pastry or a drink in a mug, reply:\n" +
    MEAL_SHAPE +
    "\n\n" +
    'If it is none of these, reply: {"kind":"none"}\n\n' +
    "For a label or a menu: Copy only what is printed in the photo. Never work out a brand, a flavor or an ingredient from the package colors, from the other text, or from what you know about the product. When a name, a flavor or an ingredient list is not printed in the photo or is not legible, use an empty string.\n\n" +
    MEAL_RULES +
    menuRules(PHOTO_HEADING_RULE) +
    vocab(concepts)
  );
}

/** Two photos of one plate, read together. Only a meal has a second photo, so labels and menus aren't in it. */
export function secondPrompt(concepts: Concept[]): string {
  return (
    "You read photos of prepared food for a demo app. The two attached images should show the same meal. Image 2 was taken from another angle, or after the food was stirred, cut or moved, to show what Image 1 hides. Reply with one JSON object and nothing else.\n\n" +
    "If both show the same meal, reply:\n" +
    MEAL_SHAPE +
    '\n\nIf Image 2 shows a different meal or no food, reply: {"kind":"different"}\n\n' +
    'For two images: "foods" lists every food you can see in either image, each once. Go through Image 1, then look in Image 2 for what was underneath, behind or mixed in. Set "sure" to true when either image settles it.\n\n' +
    MEAL_RULES +
    "Concept ids:\n" +
    vocab(concepts)
  );
}

/** A dish as the typed-menu prompt carries it. `section` is the heading it sits under, when it has one. */
export type MenuDish = { name: string; text: string; section?: string };

const dishLine = (d: MenuDish, i: number) => i + 1 + ". " + d.name + (d.text ? " - " + d.text : "");
/** The line printed where the heading changes. Brackets inside a heading would read as a second one, so they go. */
const headingLine = (section: string) => "[" + (section.replace(/[\[\]\s]+/g, " ").trim() || "no heading") + "]";

/** The menu text one request may carry. */
const MENU_CHARS = 8000;

/** How many dishes, counted from the top, fit in one request. Always whole dishes, never a cut line. */
export function fitDishes(dishes: MenuDish[], maxChars = MENU_CHARS): number {
  let used = 0;
  let n = 0;
  let section = "";
  for (const d of dishes) {
    used += dishLine(d, n).length + 1;
    // A heading is printed once, where it changes, and takes room like any other line.
    if ((d.section || "") !== section) {
      section = d.section || "";
      used += headingLine(section).length + 1;
    }
    if (used > maxChars && n > 0) break;
    n++;
  }
  return n;
}

/** The numbered dishes, with each heading on a line of its own where it changes. Only dishes are numbered. */
function menuLines(dishes: MenuDish[]): string[] {
  const out: string[] = [];
  let section = "";
  dishes.forEach((d, i) => {
    if ((d.section || "") !== section) {
      section = d.section || "";
      out.push(headingLine(section));
    }
    out.push(dishLine(d, i));
  });
  return out;
}

/** Send only as many dishes as fitDishes allows. */
export function inferPrompt(concepts: Concept[], dishes: MenuDish[]): string {
  return (
    "Below is a restaurant menu with numbered lines, for a demo app. Reply with one JSON object and nothing else:\n" +
    '{"items":[{"line":1,"likely":[{"concept":"one id from the list","why":"one short sentence"}]}]}\nInclude only lines that have at least one likely item.\n\n' +
    menuRules(TYPED_HEADING_RULE) +
    vocab(concepts) +
    "\n\nMenu:\n" +
    menuLines(dishes).join("\n")
  );
}

/** One dish, asked about on its own: what it is commonly made with, and what goes in after the heat. */
export function dishPrompt(concepts: Concept[], dish: MenuDish): string {
  return (
    "Below is one dish, for a demo app. Reply with one JSON object and nothing else:\n" +
    '{"usual":[' +
    USUAL_SHAPE +
    "]}\n\nRules:\n" +
    usualRules("") +
    "- Go by the usual recipe for a dish of this name. Use an empty array when you do not know the dish.\n- Do not say whether anything is safe or unsafe.\n\nConcept ids:\n" +
    vocab(concepts) +
    "\n\nDish:\n" +
    menuLines([dish]).join("\n")
  );
}

const line = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const block = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function hints(v: unknown, conceptIds: string[]): Hint[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((h): h is { concept: string; why?: unknown } => !!h && typeof h === "object" && conceptIds.includes((h as { concept?: unknown }).concept as string))
    .slice(0, 6)
    .map((h) => ({ concept: h.concept, why: line(h.why, 200) }));
}

/** A food's name as a list shows it. Empty when there is nothing usable in it. */
const foodName = (v: unknown) => line(v, 40).replace(/^[\s"'.,;:-]+|[\s"'.,;:-]+$/g, "");

/** Every food seen on a plate, each once. A sure mention replaces an unsure one of the same food. */
function plateFoods(v: unknown): PlateFood[] {
  const out: PlateFood[] = [];
  for (const raw of Array.isArray(v) ? v : []) {
    const f = raw && typeof raw === "object" ? (raw as { food?: unknown; sure?: unknown }) : null;
    const name = f ? foodName(f.food) : "";
    if (!f || !name) continue;
    const sure = f.sure === true;
    const same = out.find((x) => norm(x.name) === norm(name));
    if (!same) out.push({ name, sure });
    else if (sure) same.sure = true;
  }
  return out.slice(0, PLATE_FOODS);
}

/** The foods seen that Claude tied to a rule, in the shape `sightings` reads. */
const taggedFoods = (v: unknown): unknown[] =>
  (Array.isArray(v) ? v : []).map((f) => (f && typeof f === "object" ? { concept: f.concept, sure: f.sure, what: foodName(f.food) } : null));

/** One food to an entry: no note after a comma on how it is cut or cooked, and salt and pepper are two. */
function oneFoodEach(raw: unknown): unknown[] {
  if (!raw || typeof raw !== "object") return [];
  const food = line((raw as { food?: unknown }).food, 80).split(",")[0];
  const pair = food.match(/^(salt) and ((?:[a-z]+ )?pepper)$/i);
  return (pair ? [pair[1], pair[2]] : [food]).map((f) => ({ ...raw, food: f }));
}

/** What a dish is commonly made with, each food once, and the guesses among them that a rule is about. A "sometimes" is never a guess. */
export function normalizeUsual(v: unknown, conceptIds: string[]): { usual: UsualFood[]; likely: Hint[] } {
  const usual: UsualFood[] = [];
  const likely: { concept: string; why: string }[] = [];
  for (const raw of (Array.isArray(v) ? v : []).flatMap(oneFoodEach)) {
    if (!raw || typeof raw !== "object" || usual.length >= USUAL_FOODS) continue;
    const u = raw as { food?: unknown; often?: unknown; when?: unknown; concept?: unknown; why?: unknown };
    const name = foodName(u.food);
    if (!name || usual.some((x) => norm(x.name) === norm(name))) continue;
    const often = u.often === "usually" ? "usually" : "sometimes";
    const known = typeof u.concept === "string" && conceptIds.includes(u.concept) && guessFits(u.concept, norm(name), norm(line(u.why, 200))) ? u.concept : "";
    usual.push({ name, often, late: u.when === "after", by: "ai", ...(known ? { concept: known } : {}) });
    if (known && often === "usually" && !likely.some((h) => h.concept === known)) {
      likely.push({ concept: known, why: line(u.why, 200) || `This dish is usually made with ${name}.` });
    }
  }
  return { usual, likely };
}

/** What was seen on a plate: known concepts only, each once. A sure sighting replaces an unsure one of the same thing. */
function sightings(v: unknown, conceptIds: string[]): Sighting[] {
  if (!Array.isArray(v)) return [];
  const out: Sighting[] = [];
  for (const raw of v) {
    if (!raw || typeof raw !== "object") continue;
    const s = raw as { concept?: unknown; sure?: unknown; what?: unknown };
    if (typeof s.concept !== "string" || !conceptIds.includes(s.concept)) continue;
    // Only a plain true counts as sure. Anything else, a string or a number, is read as not sure.
    const what = line(s.what, 80);
    const next = settleTie({ concept: s.concept, sure: s.sure === true, what }, norm(what));
    if (!next) continue;
    const at = out.findIndex((x) => x.concept === next.concept);
    if (at < 0) out.push(next);
    else if (next.sure && !out[at].sure) out[at] = next;
  }
  return out.slice(0, MEAL_SEEN);
}

/** Coerce Claude's reply into a known shape. Anything unexpected becomes {kind: "none"}. */
export function normalizeScan(json: unknown, conceptIds: string[]): ScanResult {
  const o = json as { kind?: unknown; items?: unknown } & Record<string, unknown>;
  if (!o || typeof o !== "object") return { kind: "none" };
  if (o.kind === "different") return { kind: "different" };
  if (o.kind === "empty") return { kind: "empty" };
  if (o.kind === "product") {
    return {
      kind: "product",
      name: line(o.name, 120),
      brand: line(o.brand, 80),
      ingredients: block(o.ingredients, 4000),
      notes: block(o.notes, 600),
    };
  }
  if (o.kind === "menu" && Array.isArray(o.items)) {
    const items = o.items
      .filter((it): it is Record<string, unknown> => !!it && typeof it === "object")
      .map((it) => ({ name: line(it.name, 120), text: line(it.text, 300), section: typeof it.section === "string" ? tidyHeading(it.section) : "", likely: hints(it.likely, conceptIds) }))
      .filter((it) => it.name);
    return items.length ? { kind: "menu", items: items.slice(0, MENU_PHOTO_DISHES), truncated: items.length > MENU_PHOTO_DISHES } : { kind: "none" };
  }
  if (o.kind === "meal") {
    const name = line(o.name, 120);
    // A meal with no name is still a meal: the person types the name. A guess is never treated as sure.
    const foods = plateFoods(o.foods);
    // Crumbs and smears are not a dish. Unless the reader is sure of the dish, a plate that holds nothing else is an empty one.
    if (!(name && o.sure === true) && onlyLeftovers(foods.map((f) => ({ name: norm(f.name), sure: f.sure })))) return { kind: "empty" };
    const guessed = normalizeUsual(o.usual, conceptIds);
    const made = dropCookedInAlcohol([name, ...foods.map((f) => f.name)].map(norm), guessed.usual, guessed.likely);
    return {
      kind: "meal",
      name,
      sure: Boolean(name) && o.sure === true,
      seen: sightings([...taggedFoods(o.foods), ...(Array.isArray(o.seen) ? o.seen : [])], conceptIds),
      likely: hints([...made.likely, ...(Array.isArray(o.likely) ? o.likely : [])], conceptIds),
      foods,
      usual: made.usual,
    };
  }
  return { kind: "none" };
}

export function normalizeInfer(json: unknown, conceptIds: string[], dishCount: number): { items: { line: number; likely: Hint[] }[] } {
  const raw = json && typeof json === "object" ? (json as { items?: unknown }).items : null;
  if (!Array.isArray(raw)) return { items: [] };
  const items: { line: number; likely: Hint[] }[] = [];
  for (const it of raw) {
    const n = Number(it && (it as { line?: unknown }).line);
    if (!Number.isInteger(n) || n < 1 || n > dishCount) continue;
    const likely = hints((it as { likely?: unknown }).likely, conceptIds);
    if (likely.length) items.push({ line: n, likely });
  }
  return { items };
}

/** What a finished call says about itself. Numbers and one short word; nothing from the photo or the reply. */
export interface ClaudeReport {
  /** Why the model stopped, such as end_turn or max_tokens. */
  stop: string;
  inputTokens: number;
  outputTokens: number;
  /** True when the reply held a thinking block, which means the model reasoned before it answered. */
  thought: boolean;
}

/**
 * One Messages API call. Resolves with the JSON value in Claude's reply; throws ClaudeError otherwise, with the cause
 * in `detail`: timeout, network, "status N", unreadable, "no json", or "cut off" when the answer ran out of room.
 */
export async function askClaude(opts: {
  prompt: string;
  /** One photo, or two of the same plate. Two are numbered, because the question refers to them by number. */
  images?: { mediaType: string; base64: string }[];
  apiKey: string;
  model: string;
  fetchImpl?: typeof fetch;
  /** How long to wait for the whole reply. */
  limitMs?: number;
  /** Told how a call ended once a reply has come back, whether or not the reply could be used. */
  report?: (r: ClaudeReport) => void;
}): Promise<unknown> {
  const content: unknown[] = [];
  const images = opts.images ?? [];
  images.forEach((image, i) => {
    if (images.length > 1) content.push({ type: "text", text: `Image ${i + 1}:` });
    content.push({ type: "image", source: { type: "base64", media_type: image.mediaType, data: image.base64 } });
  });
  content.push({ type: "text", text: opts.prompt });

  // The only thing that fires this signal is the time limit, so a fired signal means a timeout.
  const signal = AbortSignal.timeout(opts.limitMs ?? CLAUDE_LIMIT_MS);
  let res: Response;
  try {
    res = await (opts.fetchImpl ?? fetch)(MESSAGES_URL, {
      method: "POST",
      headers: { "x-api-key": opts.apiKey, "anthropic-version": API_VERSION, "content-type": "application/json" },
      body: JSON.stringify({ model: opts.model, max_tokens: 4000, messages: [{ role: "user", content }] }),
      signal,
    });
  } catch {
    throw new ClaudeError(signal.aborted ? "timeout" : "network");
  }
  if (!res.ok) {
    const refusal: unknown = await res.json().catch(() => null);
    throw new ClaudeError("status " + res.status, refusalReason(refusal), res.headers.get("request-id") ?? undefined);
  }
  let body: { content?: { type?: string; text?: string }[]; stop_reason?: unknown; usage?: { input_tokens?: unknown; output_tokens?: unknown } } | null;
  try {
    body = await res.json();
  } catch {
    throw new ClaudeError(signal.aborted ? "timeout" : "unreadable");
  }
  const blocks = Array.isArray(body?.content) ? body.content : [];
  const stop = typeof body?.stop_reason === "string" ? body.stop_reason : "";
  const count = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  opts.report?.({
    stop,
    inputTokens: count(body?.usage?.input_tokens),
    outputTokens: count(body?.usage?.output_tokens),
    thought: blocks.some((b) => b && b.type === "thinking"),
  });
  const text = blocks
    .filter((b) => b && b.type === "text" && typeof b.text === "string")
    .map((b) => b.text)
    .join("\n");
  const value = extractJson(text);
  // Thinking and the answer share one allowance. When it runs out, the answer stops mid-way and can't be read.
  if (value === null) throw new ClaudeError(stop === "max_tokens" ? "cut off" : "no json");
  return value;
}

export type ClaudeFailure = "reader_timeout" | "reader_busy" | "reader_setup" | "reader_reply";

/** Sort a failed call by what the person can do about it. The phone turns the result into a sentence. */
export function claudeFailure(detail: string): ClaudeFailure {
  if (detail === "timeout") return "reader_timeout";
  if (detail === "network") return "reader_busy";
  const status = detail.match(/^status (\d{3})$/);
  if (status) {
    const n = Number(status[1]);
    // The statuses Anthropic's own client retries: a rate limit, a conflict, or trouble on their side. The rest
    // (the key, billing, permissions, the model name, the request itself) won't get better by trying again.
    return n === 408 || n === 409 || n === 429 || n >= 500 ? "reader_busy" : "reader_setup";
  }
  return "reader_reply";
}

const LOG_KINDS = new Set(["product", "menu", "meal", "different", "empty", "none", "infer"]);
/** A value for the log: at most 20 letters, digits and underscores, so no sentence can ride along. */
const logWord = (s: string) => s.replace(/[^A-Za-z0-9]+/g, "_").slice(0, 20);
const logCount = (n: number | undefined) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.round(n) : 0);

/**
 * The one line the server writes per Claude call: how it went, how long it took, and the model's own counts.
 * It exists because a failed read otherwise leaves no trace. It never holds the photo, a name, or anything typed.
 */
export function claudeLogLine(
  route: "read" | "infer",
  r: ({ ok: true; kind: string } | { ok: false; detail: string; why?: RefusalReason; requestId?: string }) & { ms: number; /** Said only when there were two. */ photos?: number; chars?: number; report?: ClaudeReport },
): string {
  const parts = r.ok
    ? ["ok", "kind=" + (LOG_KINDS.has(r.kind) ? r.kind : "other")]
    : ["failed", "reason=" + claudeFailure(r.detail), "detail=" + logWord(r.detail), ...(r.why ? ["why=" + r.why] : [])];
  if (r.photos && r.photos > 1) parts.push("photos=" + logCount(r.photos));
  parts.push("ms=" + logCount(r.ms));
  if (r.chars !== undefined) parts.push("chars=" + logCount(r.chars));
  if (r.report) {
    parts.push("stop=" + logWord(r.report.stop), "in=" + logCount(r.report.inputTokens), "out=" + logCount(r.report.outputTokens), "thought=" + (r.report.thought ? "yes" : "no"));
  }
  if (!r.ok && r.requestId && /^req_[A-Za-z0-9]{1,60}$/.test(r.requestId)) parts.push("req=" + r.requestId);
  return `[${route}] ` + parts.join(" ");
}
