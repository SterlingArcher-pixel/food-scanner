/* What happens when a barcode is looked up, from the phone's side. Kept out of the component so it can be tested. */
import { FDC_DEMO_KEY, fetchFdc, withUsda } from "@/lib/fdc";
import type { LookupOutcome } from "@/lib/messages";
import { normalizeCode, type ProductInfo } from "@/lib/product";

export interface LookupResult {
  outcome: LookupOutcome;
  product?: ProductInfo;
}

type ServerAnswer = ProductInfo & { usda?: "found" | "none" | "error" | "not_asked"; nih?: "found" | "none" | "error" };

const outcomeFor = (p: ProductInfo): LookupOutcome => (p.source === "usda" ? "found_usda" : p.source === "dsld" ? "found_dsld" : "found");

/**
 * Ask the app's server for the product. The server looks in Open Food Facts, then USDA, then NIH's supplement labels.
 * If it comes back without an ingredient list, and the server didn't get an answer from USDA itself, the phone asks
 * USDA directly with the public demo key. An outage on both sides is
 * reported as an outage, never as a product that doesn't exist.
 */
export async function lookupProduct(raw: string, fetchImpl: typeof fetch = fetch): Promise<LookupResult> {
  const code = normalizeCode(raw);
  if (!code) return { outcome: "bad_code" };
  let server: ServerAnswer | null = null;
  try {
    const r = await fetchImpl(`/api/product/${encodeURIComponent(code)}`);
    const j = (await r.json().catch(() => null)) as ServerAnswer | null;
    if (r.status === 400) return { outcome: "bad_code" };
    if (r.ok && j && j.status) server = j;
  } catch {
    // the server couldn't be reached; the phone can still ask USDA
  }
  if (server && server.status === "found") return { outcome: outcomeFor(server), product: server };
  const usdaAnswered = server?.usda === "found" || server?.usda === "none";
  if (!usdaAnswered) {
    try {
      const fdc = await fetchFdc(code, { apiKey: FDC_DEMO_KEY, fetchImpl });
      const base: ProductInfo = server ?? { status: "not_found", code, name: "", brand: "", ingredients: "", url: "" };
      if (fdc) return { outcome: "found_usda", product: withUsda(base, fdc) };
    } catch {
      // USDA turned the phone away or couldn't be reached; fall through to what the server said
    }
  }
  if (!server) return { outcome: "unreachable" };
  return server.status === "not_found" ? { outcome: "not_found" } : { outcome: server.status, product: server };
}
