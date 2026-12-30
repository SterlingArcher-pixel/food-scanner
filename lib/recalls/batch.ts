/* Matching a list of products against the recall lists in one go, for the kitchen list. */
import { KITCHEN_MAX } from "@/lib/limits";
import { checkRecalls } from "./check";
import type { FdaRecord } from "./fda";
import type { FsisRecord } from "./fsis";
import { normalizeCode } from "@/lib/product";
import { canCheck, type ProductRef, type SourceResult } from "./match";

export type BatchAnswer = { results: SourceResult[] } | { error: "too_vague" };

/** Run a loader once however many products ask for its list. A failure is shared too, and is not retried inside one batch. */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let held: Promise<T> | null = null;
  return () => (held ??= load());
}

/**
 * Each product's answer, in the order asked. Both lists are read once for the whole batch.
 * A product with too little of a name to match anything gets "too_vague" in place of a "no match" that would claim a check.
 */
export async function recallBatch(
  products: ProductRef[],
  loaders: { fda: () => Promise<FdaRecord[]>; fsis: () => Promise<FsisRecord[]> },
  /** Told once per source why it failed, for the server log. */
  onError: (source: "FDA" | "USDA", why: string) => void = () => {},
): Promise<BatchAnswer[]> {
  const shared = { fda: once(loaders.fda), fsis: once(loaders.fsis) };
  const told = new Set<string>();
  const tell = (source: "FDA" | "USDA", why: string) => {
    if (told.has(source)) return;
    told.add(source);
    onError(source, why);
  };
  const out: BatchAnswer[] = [];
  for (const product of products) {
    out.push(canCheck(product) ? { results: await checkRecalls(product, shared, tell) } : { error: "too_vague" });
  }
  return out;
}

/** The longest request body the batch route reads: sixty products at their longest, with room for JSON around them. */
export const BATCH_BODY_MAX = 32_000;

const field = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");

/**
 * The products in a batch request. Only a brand, a name and a barcode are read from each entry; anything else sent is dropped here.
 * A junk entry stays in its place as an empty product, so each answer still lines up with the entry it is for.
 */
export function readBatchBody(body: unknown): { items: ProductRef[] } | { error: "bad_request" | "missing_product" | "too_many" } {
  const list = body && typeof body === "object" && !Array.isArray(body) ? (body as { items?: unknown }).items : undefined;
  if (!Array.isArray(list)) return { error: "bad_request" };
  if (!list.length) return { error: "missing_product" };
  if (list.length > KITCHEN_MAX) return { error: "too_many" };
  return {
    items: list.map((v) => {
      const o = v && typeof v === "object" ? (v as { brand?: unknown; name?: unknown; code?: unknown }) : {};
      const code = typeof o.code === "string" ? normalizeCode(o.code) : null;
      return { brand: field(o.brand, 120), name: field(o.name, 160), ...(code ? { code } : {}) };
    }),
  };
}
