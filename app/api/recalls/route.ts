import { cacheLife } from "next/cache";
import type { NextRequest } from "next/server";
import { json } from "@/lib/http";
import { checkRecalls, fdaHits, fsisActive } from "@/lib/recalls/check";
import type { FsisRecord } from "@/lib/recalls/fsis";
import type { RecallHit } from "@/lib/recalls/match";

/* Both lookups are kept for an hour. A failure throws, so an outage is never cached. `at` is when the data was fetched. */
async function cachedFda(brand: string, name: string): Promise<{ at: string; hits: RecallHit[] }> {
  "use cache: remote";
  cacheLife({ stale: 300, revalidate: 3600, expire: 7200 });
  const hits = await fdaHits({ brand, name }, { apiKey: process.env.OPENFDA_API_KEY || undefined });
  return { at: new Date().toISOString(), hits };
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

  const fetched: string[] = [];
  const results = await checkRecalls(
    { brand, name },
    {
      fda: async () => {
        const r = await cachedFda(brand, name);
        fetched.push(r.at);
        return r.hits;
      },
      fsis: async () => {
        const r = await cachedFsis();
        fetched.push(r.at);
        return r.list;
      },
    },
  );
  // The older of the two fetch times, so "as of" never claims fresher data than was used.
  const checkedAt = fetched.sort()[0] ?? new Date().toISOString();
  return json({ checkedAt, results });
}
