/*
 * The order a barcode is looked up in: Open Food Facts, then USDA FoodData Central, then NIH's supplement
 * label database. The search stops at the first ingredient list. Kept apart from the route so it can be tested.
 */
import { withDsld, type DsldProduct } from "@/lib/dsld";
import { withUsda, type FdcProduct } from "@/lib/fdc";
import { reason } from "@/lib/fetching";
import type { ProductInfo } from "@/lib/product";

export interface ProductSources {
  off: (code: string) => Promise<ProductInfo>;
  /** Left out when the server has no USDA key. The phone then asks USDA itself. */
  fdc?: (code: string) => Promise<FdcProduct | null>;
  dsld: (code: string) => Promise<DsldProduct | null>;
  log?: (message: string) => void;
}

/** What each later source said. "error" is an outage, which is never treated as "has nothing". */
export type Asked = "found" | "none" | "error" | "not_asked";

export async function findProduct(code: string, deps: ProductSources): Promise<{ status: number; body: unknown }> {
  const log = deps.log ?? ((m: string) => console.error(m));

  let off: ProductInfo | null = null;
  try {
    off = await deps.off(code);
  } catch (e) {
    log(`[product] Open Food Facts failed: ${reason(e)}`);
  }
  if (off && off.status === "found") return { status: 200, body: off };

  // No ingredient list yet. `usda` tells the phone whether to ask USDA itself: it does when this server has
  // no key ("not_asked") or was turned away ("error").
  let usda: Asked = "not_asked";
  let fdc: FdcProduct | null = null;
  if (deps.fdc) {
    try {
      fdc = await deps.fdc(code);
      usda = fdc ? "found" : "none";
    } catch (e) {
      log(`[product] USDA FoodData Central failed: ${reason(e)}`);
      usda = "error";
    }
  }

  // Still nothing: supplements and herbal products are mostly in neither of those, so NIH is asked last.
  let nih: Asked = "not_asked";
  let dsld: DsldProduct | null = null;
  if (!fdc) {
    try {
      dsld = await deps.dsld(code);
      nih = dsld ? "found" : "none";
    } catch (e) {
      log(`[product] NIH supplement labels failed: ${reason(e)}`);
      nih = "error";
    }
  }

  if (!off && !fdc && !dsld) return { status: 502, body: { error: "unreachable", usda, nih } };
  const base: ProductInfo = off ?? { status: "not_found", code, name: "", brand: "", ingredients: "", url: "" };
  const filled = fdc ? withUsda(base, fdc) : withDsld(base, dsld);
  return { status: 200, body: { ...filled, usda, ...(nih === "not_asked" ? {} : { nih }) } };
}
