/* Fetching the two recall sources. Each fails on its own; a failure is never turned into "no recalls". */
import { buildFdaUrl, parseFda } from "./fda";
import { FSIS_URL, parseFsis, trimFsis, type FsisRecord } from "./fsis";
import type { ProductRef, RecallHit, SourceResult } from "./match";

async function getJson(url: string, fetchImpl: typeof fetch, ms: number): Promise<{ status: number; body: unknown }> {
  let res: Response;
  try {
    res = await fetchImpl(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(ms) });
  } catch {
    throw new Error("unreachable");
  }
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new Error("unreadable");
  }
  return { status: res.status, body };
}

/** FDA hits for one product. openFDA answers 404 with a NOT_FOUND body when a search has no results. */
export async function fdaHits(
  product: ProductRef,
  opts: { fetchImpl?: typeof fetch; apiKey?: string } = {},
): Promise<RecallHit[]> {
  const { status, body } = await getJson(buildFdaUrl(product, opts.apiKey), opts.fetchImpl ?? fetch, 8000);
  if (status !== 200 && status !== 404) throw new Error("unreachable");
  return parseFda(body, product);
}

/** USDA's list of recalls and alerts that aren't archived, trimmed for caching. */
export async function fsisActive(fetchImpl: typeof fetch = fetch): Promise<FsisRecord[]> {
  const { status, body } = await getJson(FSIS_URL, fetchImpl, 12000);
  if (status !== 200) throw new Error("unreachable");
  return trimFsis(body);
}

export async function checkRecalls(
  product: ProductRef,
  loaders: { fda: () => Promise<RecallHit[]>; fsis: () => Promise<unknown> },
): Promise<SourceResult[]> {
  const [fda, usda] = await Promise.allSettled([loaders.fda(), loaders.fsis().then((list) => parseFsis(list, product))]);
  return [
    fda.status === "fulfilled" ? { source: "FDA", status: "ok", hits: fda.value } : { source: "FDA", status: "error" },
    usda.status === "fulfilled" ? { source: "USDA", status: "ok", hits: usda.value } : { source: "USDA", status: "error" },
  ];
}
