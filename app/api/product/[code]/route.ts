import { cacheLife } from "next/cache";
import { json } from "@/lib/http";
import { fetchProduct, normalizeCode, type ProductInfo } from "@/lib/product";

/** Open Food Facts lookup, kept for 24 hours. A failure throws, so an outage is never cached. */
async function cachedProduct(code: string): Promise<ProductInfo> {
  "use cache: remote";
  cacheLife({ stale: 300, revalidate: 86400, expire: 172800 });
  return fetchProduct(code);
}

export async function GET(_request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  let decoded = raw;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    // keep the raw value; normalizeCode rejects it below
  }
  const code = normalizeCode(decoded);
  if (!code) return json({ error: "bad_code" }, 400);
  try {
    return json(await cachedProduct(code));
  } catch {
    return json({ error: "unreachable" }, 502);
  }
}
