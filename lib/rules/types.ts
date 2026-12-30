export type MedId = "tac" | "tacxr" | "cyc" | "sir" | "evr" | "myc" | "oth";
export type Mode = "product" | "menu" | "meal";
/** What the typed-entry panel can be set to. A meal only ever comes from a photo. */
export type EntryMode = Exclude<Mode, "meal">;
export type Level = "avoid" | "check" | "ask";
/**
 * "heading" is for a menu: nothing on the dish's own line says it, but the heading it sits under does.
 * "usda" is an ingredient in USDA's own recipe for the dish, which is a guess about this one like any other.
 * The last three are for a meal photo: named in the dish name, seen on the plate, or seen but not certain.
 */
export type Evidence = "label" | "name" | "category" | "menu" | "typical" | "usda" | "ai" | "heading" | "dish" | "seen" | "unsure";
export type Verdict = "avoid" | "check" | "none";

export interface Source {
  short: string;
  name: string;
  url?: string;
  /** Cite this source only when the profile includes one of these medications. */
  only?: MedId[];
}

export interface Rule {
  id: string;
  /**
   * The id of another rule about the same food, where two rules exist because two medications have different sources.
   * Claude, the typical-recipe list and a photo sighting name the food by that one id, and it reaches whichever rule is on.
   */
  sameAs?: string;
  kind: "drug" | "food" | "team";
  label: string;
  /** Level when the ingredient is printed. A likely, unprinted ingredient always shows as "ask". */
  action: "avoid" | "check";
  /** Medications the rule applies to. Missing means everyone. */
  meds?: MedId[];
  terms: string[];
  /** Leave the rule out when the profile includes one of these, because a fuller rule already covers it. */
  unless?: MedId[];
  /** Skip a match when the text just before it matches this. */
  notAfter?: RegExp;
  /** Skip a match when the text just after it matches this. */
  notBefore?: RegExp;
  /** Terms whose plural is a different word, so only the word as written counts. */
  noPlural?: string[];
  /** Like notBefore, for one term only, keyed by the term as written in `terms`. */
  termNotBefore?: Record<string, RegExp>;
  /**
   * The rule is about amount: it fires only where the food is the main ingredient. On a package that means a supplement,
   * the food as the first ingredient, or a product name matching `name` (a shot, tea, powder or the root itself).
   * On a menu or a plate, printed words and sightings are ignored and only a typical-recipe line (a drink made from it) counts,
   * unless `menu` is "terms".
   */
  doseOnly?: {
    /** A product name that marks the food as the main thing. Without it, any match of the rule's words in the name counts. */
    name?: RegExp;
    /** Text anywhere on the package that marks it as the main thing, such as an alcohol statement. */
    anywhere?: RegExp;
    /** Whether a supplement label counts as the main thing. Default true. */
    supplements?: boolean;
    /** "terms": on a menu or a plate, printed words count as usual; only packages are held to the main-ingredient test. */
    menu?: "terms";
  };
  why: string;
  safer?: string;
  /** A caution about swapping this food for a similar one. Used where the sources name nothing that is OK in its place. */
  swapNote?: string;
  ask?: string;
  src: string[];
  /** How the concept is described to Claude. */
  ai: string;
  /** Rests on a transplant center's handout or a published study, with no FDA label behind it. Shown as "Ask your team", never as Avoid. */
  handout?: true;
  /**
   * Rests on a published list of named products, such as a hospital sheet's herbal products. Only the list's own words
   * reach it: a link the photo reader or a recipe guess makes counts when what it was made about holds one of them.
   * Also used for potassium chloride, so a guess that a dish has ordinary salt in it is never read as a salt substitute.
   */
  listed?: true;
}

export interface Profile {
  meds: MedId[];
  team: string;
}

export interface Hint {
  concept: string;
  why: string;
}

/** Something the photo reader named on a plate. `sure` is false when it could be this or something that looks like it. */
export interface Sighting {
  concept: string;
  sure: boolean;
  /** What the reader saw, in a few words. */
  what: string;
}

/** A food the photo reader saw on a plate, in plain words, whether or not any rule is about it. */
export interface PlateFood {
  name: string;
  sure: boolean;
}

/** A food a dish is commonly made with. Nobody has said it is in this one. */
export interface UsualFood {
  name: string;
  often: "usually" | "sometimes";
  /** Normally added once the cooking is done, so heat never reaches it. It never takes a flag away. */
  late: boolean;
  by: "usda" | "ai";
  /** USDA's name for the dish this came from. */
  dish?: string;
  /** The rule Claude said this food belongs to. */
  concept?: string;
}

export interface Item {
  name: string;
  text: string;
  /** The menu heading this dish sits under, as written. Used for menus only. */
  section?: string;
  hints?: Hint[];
  /** What a photo of the plate showed. Used for meals only. */
  seen?: Sighting[];
  /** Every food a photo of the plate showed. Matched against the rules' own words here, care-team list included. Meals only. */
  foods?: PlateFood[];
  /** What the dish is commonly made with. A match is only ever a question. Menus and meals. */
  usual?: UsualFood[];
  /** Rules that the product's Open Food Facts categories point at. Used for packaged products only. */
  tagged?: { concept: string; name: string }[];
}

export interface Flag {
  rule: Rule;
  level: Level;
  evidence: Evidence;
  matched: string;
  inferWhy: string;
  why: string;
  labelNote: string;
  safer: string;
  swapNote: string;
  ask: string;
  sources: Source[];
}

export interface ItemResult {
  name: string;
  text: string;
  /** The menu heading the dish was read under, when it had one. Shown above the dish, so the reader can see what was used. */
  section?: string;
  flags: Flag[];
  notes: string[];
  statements: string[];
  verdict: Verdict;
}
