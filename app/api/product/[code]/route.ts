import { cacheLife } from "next/cache";
import { fetchDsld, type DsldProduct } from "@/lib/dsld";
import { fetchFdc, type FdcProduct } from "@/lib/fdc";
import { json } from "@/lib/http";
import { fetchProduct, normalizeCode, type ProductInfo } from "@/lib/product";
import { findProduct } from "@/lib/product-sources";

/** Open Food Facts lookup, kept for 24 hours. A failure throws, so an outage is never cached. */
async function cachedProduct(code: string): Promise<ProductInfo> {
  "use cache: remote";
  cacheLife({ stale: 300, revalidate: 86400, expire: 172800 });
  return fetchProduct(code);
}

/** USDA FoodData Central lookup, kept for 24 hours. Only called when the owner has set a key. */
async function cachedFdc(code: string): Promise<FdcProduct | null> {
  "use cache: remote";
  cacheLife({ stale: 300, revalidate: 86400, expire: 172800 });
  return fetchFdc(code, { apiKey: process.env.FDC_API_KEY || "" });
}

/** NIH Dietary Supplement Label Database lookup, kept for 24 hours. It needs no key. */
async function cachedDsld(code: string): Promise<DsldProduct | null> {
  "use cache: remote";
  cacheLife({ stale: 300, revalidate: 86400, expire: 172800 });
  return fetchDsld(code);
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

  const found = await findProduct(code, {
    off: cachedProduct,
    fdc: process.env.FDC_API_KEY ? cachedFdc : undefined,
    dsld: cachedDsld,
  });
  return json(found.body, found.status);
}
