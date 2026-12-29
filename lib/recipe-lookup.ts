/* Finding USDA's recipe for a dish. It all happens on the phone, so the dish's name goes nowhere. */
import { findRecipe, isUsdaFile, type UsdaFile, type UsdaRecipe } from "@/lib/usda-recipe";

/** "down" means the recipe file couldn't be loaded, which is never shown as USDA having no recipe. */
export type RecipeAnswer = { status: "found"; recipe: UsdaRecipe } | { status: "none" } | { status: "down" };

const FILE = "/usda-dishes.json";
let loading: Promise<UsdaFile> | null = null;

/** The recipe file, loaded once, the first time a dish is looked up. A failed load is forgotten, so the next dish tries again. */
function recipes(fetchImpl: typeof fetch): Promise<UsdaFile> {
  loading ??= fetchImpl(FILE, { signal: AbortSignal.timeout(15_000) })
    .then(async (r) => {
      const j: unknown = r.ok ? await r.json() : null;
      if (!isUsdaFile(j)) throw new Error("recipe file");
      return j;
    })
    .catch((e) => {
      loading = null;
      throw e;
    });
  return loading;
}

export async function lookupRecipe(name: string, fetchImpl: typeof fetch = fetch): Promise<RecipeAnswer> {
  try {
    const recipe = findRecipe(await recipes(fetchImpl), name);
    return recipe ? { status: "found", recipe } : { status: "none" };
  } catch {
    return { status: "down" };
  }
}
