import { cacheLife } from "next/cache";
import type { NextRequest } from "next/server";
import { json } from "@/lib/http";
import { checkRecalls, fdaOngoing, fdaPage, fsisActive, type FdaPage } from "@/lib/recalls/check";
import type { FsisRecord } from "@/lib/recalls/fsis";
import { canMatch } from "@/lib/recalls/match";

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

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const brand = (params.get("brand") || "").trim().slice(0, 120);
  const name = (params.get("name") || "").trim().slice(0, 160);
  if (!brand && !name) return json({ error: "missing_product" }, 400);
  // Too little to match on. Answering "no match" would claim a check that can't happen.
  if (!canMatch({ brand, name })) return json({ error: "too_vague" }, 400);

  const fetched: string[] = [];
  const results = await checkRecalls(
    { brand, name },
    {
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
    },
    (source, why) => console.error(`[recalls] ${source} failed: ${why}`),
  );
  // The oldest fetch time, so "as of" never claims fresher data than was used.
  const checkedAt = fetched.sort()[0] ?? new Date().toISOString();
  return json({ checkedAt, results });
}
