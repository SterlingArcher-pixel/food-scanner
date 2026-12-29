import { cacheLife } from "next/cache";
import { clientKey, recipeReads } from "@/lib/attempts";
import { reason } from "@/lib/fetching";
import { json } from "@/lib/http";
import { fetchUsdaRecipe, type UsdaRecipe } from "@/lib/usda-recipe";

/** USDA's recipe for a dish, kept for a day. A failure throws, so an outage is never cached. */
async function cachedRecipe(name: string): Promise<UsdaRecipe | null> {
  "use cache: remote";
  cacheLife({ stale: 300, revalidate: 86400, expire: 172800 });
  return fetchUsdaRecipe(name, { apiKey: process.env.FDC_API_KEY || "" });
}

/**
 * What USDA says a dish is made with. The dish's name comes in the body, so it is in no address and no log.
 * "not_asked" and "error" tell the phone to ask USDA itself; "none" is USDA's own answer.
 */
export async function POST(request: Request) {
  let body: { name?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const name = typeof body?.name === "string" ? body.name.replace(/\s+/g, " ").trim().slice(0, 120).toLowerCase() : "";
  if (!name) return json({ error: "bad_request" }, 400);
  if (!process.env.FDC_API_KEY) return json({ status: "not_asked" });
  if (!recipeReads.take(clientKey(request))) return json({ error: "too_many_reads" }, 429);
  try {
    const recipe = await cachedRecipe(name);
    return json(recipe ? { status: "found", recipe } : { status: "none" });
  } catch (e) {
    console.error(`[recipe] USDA failed: ${reason(e)}`);
    return json({ status: "error" });
  }
}
