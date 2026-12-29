"use client";

import { useState } from "react";
import type { RecipeFields } from "@/lib/recipe-check";

/** The id of the link box, so the header's button can put the cursor in it. */
export const RECIPE_LINK = "rlink";

/** The recipe tab: a link to read, or the list itself. Both fill the same two boxes, so what was read can be fixed. */
export default function RecipeEntry({
  busy,
  recipe,
  onRecipe,
  onLink,
}: {
  busy: boolean;
  recipe: RecipeFields;
  onRecipe: (r: RecipeFields) => void;
  onLink: (link: string) => void;
}) {
  const [link, setLink] = useState("");
  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (link.trim()) onLink(link);
        }}
      >
        <label className="field" htmlFor={RECIPE_LINK}>
          Recipe link <span className="hint">This site opens the page to read its list.</span>
        </label>
        <div className="row">
          <div className="grow">
            {/* Not type="url": the browser would turn away a link pasted without its https, or with words around it. */}
            <input type="text" id={RECIPE_LINK} inputMode="url" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={link} onChange={(e) => setLink(e.target.value)} />
          </div>
          <button type="submit" className="btn" disabled={busy}>
            Get recipe
          </button>
        </div>
      </form>
      <label className="field" htmlFor="rname">
        Recipe name <span className="hint">It matters. A Caesar raises raw egg even when the list doesn&apos;t.</span>
      </label>
      <input type="text" id="rname" autoComplete="off" value={recipe.name} onChange={(e) => onRecipe({ ...recipe, name: e.target.value })} />
      <label className="field" htmlFor="rtext">
        Ingredients, one per line <span className="hint">Or paste the list from any page or app</span>
      </label>
      <textarea id="rtext" rows={8} spellCheck={false} value={recipe.text} onChange={(e) => onRecipe({ ...recipe, text: e.target.value })} />
    </>
  );
}
