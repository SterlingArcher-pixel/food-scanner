import { cacheLife } from "next/cache";
import type { NextRequest } from "next/server";
import { json } from "@/lib/http";
import { BATCH_BODY_MAX, readBatchBody, recallBatch } from "@/lib/recalls/batch";
import { checkRecalls, fdaOngoing, fdaPage, fsisActive, type FdaPage } from "@/lib/recalls/check";
import type { FdaRecord } from "@/lib/recalls/fda";
import type { FsisRecord } from "@/lib/recalls/fsis";
import { normalizeCode } from "@/lib/product";
import { canCheck } from "@/lib/recalls/match";

/*
 * Both lists are read whole and kept for an hour, whatever product is asked about, so a lookup never sends
 * the product to FDA or USDA. A failure throws, so an outage is never cached. `at` is when the data was fetched.
 */
async function cachedFdaPage(skip: number): Promise<FdaPage & { at: string }> {
  "use cache: remote";
  cacheLife({ stale: 300, revalidate: 3600, expire: 7200 });
  const page = await fdaPage(skip, { apiKey: process.env.OPENFDA_API_KEY || undefined });
  return { at: new Date().toISOString(), ...page };
}

async function cachedFsis(): Promise<{ at: string; list: FsisRecord[] }> {
  "use cache: remote";
  cacheLife({ stale: 300, revalidate: 3600, expire: 7200 });
  const list = await fsisActive();
  return { at: new Date().toISOString(), list };
}

/** The two lists, read through the hour-long cache. `fetched` collects when each piece was fetched. */
function loaders(fetched: string[]): { fda: () => Promise<FdaRecord[]>; fsis: () => Promise<FsisRecord[]> } {
  return {
    fda: () =>
      fdaOngoing(async (skip) => {
        const page = await cachedFdaPage(skip);
        fetched.push(page.at);
        return page;
      }),
    fsis: async () => {
      const r = await cachedFsis();
      fetched.push(r.at);
      return r.list;
    },
  };
}

/** Only the source and the reason it failed are logged. A product is never written to the log. */
const logFailure = (source: "FDA" | "USDA", why: string) => console.error(`[recalls] ${source} failed: ${why}`);

/** The oldest fetch time, so "as of" never claims fresher data than was used. */
const oldest = (fetched: string[]) => fetched.sort()[0] ?? new Date().toISOString();

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const brand = (params.get("brand") || "").trim().slice(0, 120);
  const name = (params.get("name") || "").trim().slice(0, 160);
  const code = normalizeCode(params.get("code") || "") ?? undefined;
  if (!brand && !name) return json({ error: "missing_product" }, 400);
  // Too little to match on. Answering "no match" would claim a check that can't happen.
  if (!canCheck({ brand, name, code })) return json({ error: "too_vague" }, 400);

  const fetched: string[] = [];
  const results = await checkRecalls({ brand, name, code }, loaders(fetched), logFailure);
  return json({ checkedAt: oldest(fetched), results });
}

/*
 * A whole saved list at once, for My kitchen. The brands, names and barcodes come in the body, so they are in no address
 * and no access log, and nothing about them is stored or logged here. Both lists are read once for the whole batch.
 * The answers come back in the order sent.
 */
export async function POST(request: Request) {
  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > BATCH_BODY_MAX) return json({ error: "too_many" }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const read = readBatchBody(body);
  if ("error" in read) return json(read, 400);

  const fetched: string[] = [];
  const items = await recallBatch(read.items, loaders(fetched), logFailure);
  return json({ checkedAt: oldest(fetched), items });
}
