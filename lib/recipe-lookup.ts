/* Finding USDA's recipe for a dish, from the phone's side. */
import { FDC_DEMO_KEY } from "@/lib/fdc";
import { fetchUsdaRecipe, type UsdaRecipe } from "@/lib/usda-recipe";

/** "down" is an outage, which is never shown as USDA having no recipe. */
export type RecipeAnswer = { status: "found"; recipe: UsdaRecipe } | { status: "none" } | { status: "down" };

/**
 * Ask the app's server, which has the owner's USDA key. When it has no key, or USDA didn't answer it, the phone asks USDA
 * itself with the public trial key. The dish's name is all that is sent, in the body, so it stays out of request logs.
 */
export async function lookupRecipe(name: string, fetchImpl: typeof fetch = fetch): Promise<RecipeAnswer> {
  try {
    const r = await fetchImpl("/api/recipe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name }) });
    const j = (await r.json().catch(() => null)) as { status?: string; recipe?: UsdaRecipe } | null;
    if (r.ok && j?.status === "found" && j.recipe && Array.isArray(j.recipe.foods)) return { status: "found", recipe: j.recipe };
    if (r.ok && j?.status === "none") return { status: "none" };
  } catch {
    // the server couldn't be reached; the phone can still ask USDA
  }
  try {
    const recipe = await fetchUsdaRecipe(name, { apiKey: FDC_DEMO_KEY, fetchImpl });
    return recipe ? { status: "found", recipe } : { status: "none" };
  } catch {
    return { status: "down" };
  }
}
