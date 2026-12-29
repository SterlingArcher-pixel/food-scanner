import { clientKey, recipeOpens } from "@/lib/attempts";
import { json } from "@/lib/http";
import { openPage, PageError, recipeLink } from "@/lib/open-page";
import { englishList, readRecipe } from "@/lib/recipe-page";

/**
 * Open a recipe link and return its ingredient list. A phone can't do this itself, because browsers don't let one site
 * read another's pages. Nothing about the person is sent or accepted, and the page isn't kept. The link comes in the body,
 * so it isn't in the host's request log, and the line written here says how it went without naming the site.
 */
export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const raw = body && typeof body === "object" ? (body as { link?: unknown }).link : "";
  const link = typeof raw === "string" ? recipeLink(raw) : null;
  if (!link) return json({ error: "bad_link" }, 400);
  if (!recipeOpens.take(clientKey(request))) return json({ error: "too_many" }, 429);

  const started = Date.now();
  const failed = (why: string, status = 0) => {
    console.warn(`[recipe] failed reason=${why}${status ? ` status=${status}` : ""} ms=${Date.now() - started}`);
    return json({ error: why }, 502);
  };
  try {
    const page = await openPage(link);
    const recipe = readRecipe(page.body);
    if (!recipe) return failed("no_recipe");
    // The rules only read English. Another language would come back with no flags and look checked.
    if (!englishList(recipe.ingredients)) return failed("other_language");
    const { name, ingredients, others, shown } = recipe;
    const cut = recipe.cut || page.partial;
    console.log(`[recipe] ok ms=${Date.now() - started} chars=${page.body.length} lines=${ingredients.length}${shown ? " shown=yes" : ""}${cut ? " cut=yes" : ""}`);
    return json({ name, ingredients, others, ...(cut ? { cut: true } : {}), url: page.url, site: new URL(page.url).hostname.replace(/^www\./, "") });
  } catch (e) {
    return e instanceof PageError ? failed(e.why, e.status) : failed("unreachable");
  }
}
