/* Checking every saved item against the recall lists again. One request to this site, then the phone's own check for any list the site couldn't read. */
import type { KitchenCheck, KitchenItem, KitchenRecall } from "@/lib/kitchen";
import type { BatchAnswer } from "@/lib/recalls/batch";
import { dataTimes, fillFromBrowser, type BrowserReaders } from "@/lib/recalls/browser-fallback";
import { canMatch, type ProductRef, type SourceResult } from "@/lib/recalls/match";

const BOTH_DOWN: SourceResult[] = [
  { source: "FDA", status: "error" },
  { source: "USDA", status: "error" },
];

const isHit = (h: unknown): boolean =>
  !!h && typeof h === "object" && (["title", "reason", "date", "classification", "number", "url", "codes"] as const).every((k) => typeof (h as Record<string, unknown>)[k] === "string") && typeof (h as { near?: unknown }).near === "boolean";

function isSourceResult(v: unknown, source: "FDA" | "USDA"): v is SourceResult {
  if (!v || typeof v !== "object") return false;
  const r = v as { source?: unknown; status?: unknown; hits?: unknown; total?: unknown };
  if (r.source !== source) return false;
  return r.status === "error" || (r.status === "ok" && Array.isArray(r.hits) && r.hits.every(isHit) && typeof r.total === "number");
}

/**
 * The server's answer for one product, when it is exactly what this app's server sends: the FDA result, then the USDA one.
 * Anything else counts as both lists not checked, so a changed or broken answer is never shown as nothing found.
 */
function readAnswer(answer: unknown): SourceResult[] {
  const results = answer && typeof answer === "object" ? (answer as { results?: unknown }).results : undefined;
  if (!Array.isArray(results) || results.length !== 2) return BOTH_DOWN;
  const [fda, usda] = results as unknown[];
  return isSourceResult(fda, "FDA") && isSourceResult(usda, "USDA") ? [fda, usda] : BOTH_DOWN;
}

export interface RecheckDeps {
  /** Sends the brands and names to this site and returns its answer, one per product in the same order. */
  post: (products: ProductRef[]) => Promise<{ checkedAt: string; items: (BatchAnswer | undefined)[] }>;
  /** The phone's own readers. They keep a list for an hour, so the whole kitchen costs one read of each. */
  readers: BrowserReaders;
  now?: () => string;
}

/**
 * Every item's recall answer, by id. Only a brand and a name leave the phone, and only for items that can be matched.
 * An item whose lists couldn't be read is "error", never an empty answer.
 */
export async function recheckKitchen(items: KitchenItem[], deps: RecheckDeps): Promise<KitchenCheck> {
  const byId: Record<string, KitchenRecall> = {};
  const matchable = items.filter((i) => canMatch(i));
  for (const i of items) if (!matchable.includes(i)) byId[i.id] = { status: "vague" };
  const refs = matchable.map((i) => ({ brand: i.brand, name: i.name }));

  let server: { checkedAt: string; items: (BatchAnswer | undefined)[] } | null = null;
  if (refs.length) {
    try {
      server = await deps.post(refs);
    } catch {
      // the site couldn't be reached; the phone tries both lists itself
    }
  }
  const serverAt = server && typeof server.checkedAt === "string" ? server.checkedAt : "";
  const times: number[] = [];
  await Promise.all(
    matchable.map(async (item, n) => {
      const fromServer = readAnswer(server?.items[n]);
      const results = await fillFromBrowser(fromServer, refs[n], deps.readers).catch(() => fromServer);
      byId[item.id] = results.some((r) => r.status === "ok") ? { status: "ok", results } : { status: "error" };
      times.push(...dataTimes(serverAt, fromServer, results, deps.readers));
    }),
  );
  // The oldest list used for any item, so "as of" never claims a fresher check than was made.
  const checkedAt = times.length ? new Date(Math.min(...times)).toISOString() : deps.now ? deps.now() : new Date().toISOString();
  return { checkedAt, byId };
}
