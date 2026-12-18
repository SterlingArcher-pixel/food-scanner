import { cacheLife } from "next/cache";
import { fetchFdc, withUsda, type FdcProduct } from "@/lib/fdc";
import { reason } from "@/lib/fetching";
import { json } from "@/lib/http";
import { fetchProduct, normalizeCode, type ProductInfo } from "@/lib/product";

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

  let off: ProductInfo | null = null;
  try {
    off = await cachedProduct(code);
  } catch (e) {
    console.error(`[product] Open Food Facts failed: ${reason(e)}`);
  }
  if (off && off.status === "found") return json(off);

  // No ingredient list yet. USDA is the second place to look. `usda` tells the phone whether to ask USDA itself:
  // it does when this server has no key ("not_asked") or was turned away ("error").
  let usda: "found" | "none" | "error" | "not_asked" = "not_asked";
  let fdc: FdcProduct | null = null;
  if (process.env.FDC_API_KEY) {
    try {
      fdc = await cachedFdc(code);
      usda = fdc ? "found" : "none";
    } catch (e) {
      console.error(`[product] USDA FoodData Central failed: ${reason(e)}`);
      usda = "error";
    }
  }
  if (!off && !fdc) return json({ error: "unreachable", usda }, 502);
  const base: ProductInfo = off ?? { status: "not_found", code, name: "", brand: "", ingredients: "", url: "" };
  return json({ ...withUsda(base, fdc), usda });
}
