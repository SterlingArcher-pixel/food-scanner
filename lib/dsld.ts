/*
 * NIH's Dietary Supplement Label Database (DSLD): a third place to find a product by barcode, for supplements
 * and herbal products that Open Food Facts and USDA don't carry. NIH's Office of Dietary Supplements records
 * what each label says. It does not test the product or vouch for the label, and a label can be years old or
 * off the market, so the entry date and that status are always carried along.
 */
import { reason, requestHeaders } from "@/lib/fetching";
import type { ProductInfo } from "@/lib/product";
import { cleanText } from "@/lib/text";

const DSLD_API = "https://api.ods.od.nih.gov/dsld/v9";
const DSLD_PAGE = "https://dsld.od.nih.gov/label/";
/** How many search hits are opened to find the one whose own barcode matches. */
const MAX_LABELS = 3;

const digits = (s: unknown) => String(s ?? "").replace(/\D/g, "");
const strip0 = (s: unknown) => digits(s).replace(/^0+/, "");

/** The search reads every field of a label, the barcode among them. US barcodes are filed in their 12-digit form. */
export function dsldSearchUrl(code: string): string {
  const query = code.length === 8 ? code : strip0(code).padStart(12, "0");
  return `${DSLD_API}/search-filter?q=${query}&size=5&status=2`;
}

export interface DsldProduct {
  name: string;
  brand: string;
  ingredients: string;
  /** The date NIH entered this label, YYYY-MM-DD, or "" when it gives none. */
  listed: string;
  /** True when NIH marks the label as no longer on the market. */
  offMarket: boolean;
  url: string;
}

/** The label ids a search returned. Throws on a body that isn't a search result, so a refusal is never read as "nothing". */
export function parseDsldSearch(json: unknown): string[] {
  const hits = json && typeof json === "object" ? (json as { hits?: unknown }).hits : undefined;
  if (!Array.isArray(hits)) throw new Error("unexpected NIH response");
  return hits
    .map((h) => digits(h && typeof h === "object" ? (h as { _id?: unknown })._id : ""))
    .filter(Boolean)
    .slice(0, 5);
}

type Row = { name?: unknown; forms?: unknown; nestedRows?: unknown };

/** "Name (Form, Form)" for each row, with the rows of a blend listed after it. */
function rowNames(rows: unknown): string[] {
  if (!Array.isArray(rows)) return [];
  const out: string[] = [];
  for (const row of rows as Row[]) {
    if (!row || typeof row !== "object") continue;
    const name = cleanText(row.name);
    const forms = Array.isArray(row.forms) ? (row.forms as Row[]).map((f) => cleanText(f?.name)).filter(Boolean) : [];
    if (name) out.push(forms.length ? `${name} (${forms.join(", ")})` : name);
    out.push(...rowNames(row.nestedRows));
  }
  return out;
}

/**
 * Turn one label into a product, or null when it isn't the product that was scanned: its own barcode must be
 * the scanned one, and it must list ingredients. The label's cautions and claims are left out; only what the
 * label lists as being in the product is handed to the rules.
 */
export function parseDsldLabel(code: string, json: unknown): DsldProduct | null {
  if (!json || typeof json !== "object" || !("id" in json)) throw new Error("unexpected NIH response");
  const label = json as Record<string, unknown>;
  // NIH prints barcodes as digits with spaces. Anything with letters in it is a stock code, not a barcode.
  const printed = typeof label.upcSku === "string" ? label.upcSku : "";
  const theirs = /^[\d\s-]+$/.test(printed) ? strip0(printed) : "";
  if (!theirs || theirs !== strip0(code)) return null;
  const active = rowNames(label.ingredientRows);
  const other = label.otheringredients && typeof label.otheringredients === "object" ? (label.otheringredients as { text?: unknown; ingredients?: unknown }) : {};
  const otherNames = rowNames(other.ingredients);
  const otherText = otherNames.length ? otherNames.join(", ") : cleanText(other.text).replace(/[.\s]+$/, "");
  if (!active.length && !otherText) return null;
  const parts = [active.join(", "), otherText ? "Other ingredients: " + otherText : ""].filter(Boolean);
  const listed = String(label.entryDate ?? "");
  return {
    name: cleanText(label.fullName),
    brand: cleanText(label.brandName),
    ingredients: parts.join(". ") + ".",
    listed: /^\d{4}-\d{2}-\d{2}/.test(listed) ? listed.slice(0, 10) : "",
    offMarket: Number(label.offMarket) === 1,
    url: DSLD_PAGE + digits(label.id),
  };
}

async function getJson(url: string, fetchImpl: typeof fetch): Promise<unknown> {
  let res: Response;
  let text: string;
  try {
    // NIH is the third service asked for one barcode, and it takes two calls, so each gets a shorter wait.
    res = await fetchImpl(url, { headers: requestHeaders("application/json"), signal: AbortSignal.timeout(6000) });
    text = await res.text();
  } catch (e) {
    throw new Error("unreachable: " + reason(e));
  }
  if (!res.ok) throw new Error(`unreachable: HTTP ${res.status} ${text.slice(0, 100).replace(/\s+/g, " ")}`);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("unreadable: " + text.slice(0, 100).replace(/\s+/g, " "));
  }
}

/**
 * Ask NIH for this barcode. The search can match a number anywhere on a label, so each hit's label is opened
 * and used only if its own barcode is the scanned one. Resolves with null when NIH has no such label.
 * Throws when NIH can't be reached or answers with something else, so an outage is never read as "nothing".
 */
export async function fetchDsld(code: string, opts: { fetchImpl?: typeof fetch } = {}): Promise<DsldProduct | null> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const ids = parseDsldSearch(await getJson(dsldSearchUrl(code), fetchImpl));
  for (const id of ids.slice(0, MAX_LABELS)) {
    const product = parseDsldLabel(code, await getJson(`${DSLD_API}/label/${id}`, fetchImpl));
    if (product) return product;
  }
  return null;
}

/** Fill in NIH's ingredient list. The name and brand already found are kept; NIH's are used only when there were none. */
export function withDsld(off: ProductInfo, dsld: DsldProduct | null): ProductInfo {
  if (!dsld) return off;
  return {
    status: "found",
    code: off.code,
    name: off.name || dsld.name,
    brand: off.brand || dsld.brand,
    ingredients: dsld.ingredients,
    url: dsld.url,
    source: "dsld",
    listed: dsld.listed,
    ...(dsld.offMarket ? { offMarket: true as const } : {}),
    ...(off.tagged ? { tagged: off.tagged } : {}),
  };
}
