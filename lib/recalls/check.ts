/* Fetching the two recall sources. Each fails on its own; a failure is never turned into "no recalls". */
import { FDA_PAGE_SIZE, fdaPageUrl, matchFda, trimFda, type FdaRecord } from "./fda";
import { FSIS_URL, parseFsis, trimFsis, type FsisRecord } from "./fsis";
import type { ProductRef, SourceResult } from "./match";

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

export type FdaPage = { total: number; records: FdaRecord[] };

/** One page of FDA's ongoing food recalls. openFDA answers 404 with a NOT_FOUND body for an empty page. */
export async function fdaPage(skip: number, opts: { fetchImpl?: typeof fetch; apiKey?: string } = {}): Promise<FdaPage> {
  const { status, body } = await getJson(fdaPageUrl(skip, opts.apiKey), opts.fetchImpl ?? fetch, 15000);
  if (status !== 200 && status !== 404) throw new Error("unreachable");
  return trimFda(body);
}

/** Far above today's list of about a thousand. Past this, something is wrong with the answer. */
const FDA_MAX_RECORDS = 5000;

/**
 * Every ongoing FDA food recall, read page by page.
 * Throws when the list can't be read in full, so a short read is never matched as if it were whole.
 */
export async function fdaOngoing(loadPage: (skip: number) => Promise<FdaPage>): Promise<FdaRecord[]> {
  const first = await loadPage(0);
  if (first.total > FDA_MAX_RECORDS) throw new Error("FDA list too long");
  const skips: number[] = [];
  for (let skip = FDA_PAGE_SIZE; skip < first.total; skip += FDA_PAGE_SIZE) skips.push(skip);
  const rest = await Promise.all(skips.map(loadPage));
  const byNumber = new Map<string, FdaRecord>();
  [first, ...rest].forEach((page, p) => page.records.forEach((r, i) => byNumber.set(r.number || `row-${p}-${i}`, r)));
  if (byNumber.size < first.total) throw new Error("FDA list incomplete");
  return [...byNumber.values()];
}

/** USDA's current recalls and alerts, trimmed for caching. */
export async function fsisActive(fetchImpl: typeof fetch = fetch): Promise<FsisRecord[]> {
  const { status, body } = await getJson(FSIS_URL, fetchImpl, 15000);
  if (status !== 200) throw new Error("unreachable");
  return trimFsis(body);
}

export async function checkRecalls(
  product: ProductRef,
  loaders: { fda: () => Promise<FdaRecord[]>; fsis: () => Promise<FsisRecord[]> },
): Promise<SourceResult[]> {
  const [fda, usda] = await Promise.allSettled([
    loaders.fda().then((list) => matchFda(list, product)),
    loaders.fsis().then((list) => parseFsis(list, product)),
  ]);
  return [
    fda.status === "fulfilled" ? { source: "FDA", status: "ok", ...fda.value } : { source: "FDA", status: "error" },
    usda.status === "fulfilled" ? { source: "USDA", status: "ok", ...usda.value } : { source: "USDA", status: "error" },
  ];
}
