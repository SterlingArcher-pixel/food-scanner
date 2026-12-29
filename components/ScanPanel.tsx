"use client";

import type { ReactNode } from "react";
import { SAMPLES } from "@/lib/rules/data";
import type { EntryMode } from "@/lib/rules/types";
import type { ProductFields } from "@/lib/scan-apply";


export default function ScanPanel({
  mode,
  onMode,
  product,
  onProduct,
  menuText,
  onMenuText,
  pick,
  onPickProduct,
  onPickMenu,
  barcode,
  recipe,
  actions,
  status,
  note,
}: {
  mode: EntryMode;
  onMode: (m: EntryMode) => void;
  product: ProductFields;
  onProduct: (p: ProductFields) => void;
  menuText: string;
  onMenuText: (t: string) => void;
  pick: { product: string | null; menu: string | null };
  onPickProduct: (id: string) => void;
  onPickMenu: (id: string) => void;
  barcode?: ReactNode;
  /** The recipe tab's form. */
  recipe?: ReactNode;
  actions?: ReactNode;
  status?: string;
  note?: ReactNode;
}) {
  return (
    <section className="card scan" id="entry" aria-labelledby="h-scan">
      <div className="card__head">
        <h2 id="h-scan">Type it in</h2>
        <div className="seg" role="radiogroup" aria-label="What are you scanning">
          <input type="radio" className="sr" name="mode" id="mode-product" checked={mode === "product"} onChange={() => onMode("product")} />
          <label htmlFor="mode-product">Product</label>
          <input type="radio" className="sr" name="mode" id="mode-menu" checked={mode === "menu"} onChange={() => onMode("menu")} />
          <label htmlFor="mode-menu">Menu or dish</label>
          <input type="radio" className="sr" name="mode" id="mode-recipe" checked={mode === "recipe"} onChange={() => onMode("recipe")} />
          <label htmlFor="mode-recipe">Recipe</label>
        </div>
      </div>

      {mode === "product" ? (
        <div className="pane" id="pane-product">
          {barcode}
          <div className="field2">
            <div>
              <label className="field" htmlFor="pbrand">
                Brand
              </label>
              <input type="text" id="pbrand" autoComplete="off" value={product.brand} onChange={(e) => onProduct({ ...product, brand: e.target.value })} />
            </div>
            <div>
              <label className="field" htmlFor="pname">
                Product name
              </label>
              <input type="text" id="pname" autoComplete="off" value={product.name} onChange={(e) => onProduct({ ...product, name: e.target.value })} />
            </div>
          </div>
          <label className="field" htmlFor="ptext">
            Ingredients and label statements, as printed{" "}
            <span className="hint">Include lines such as Keep refrigerated or Pasteurized</span>
          </label>
          <textarea id="ptext" rows={4} spellCheck={false} value={product.text} onChange={(e) => onProduct({ ...product, text: e.target.value })} />
        </div>
      ) : mode === "recipe" ? (
        <div className="pane" id="pane-recipe">
          {recipe}
        </div>
      ) : (
        <div className="pane" id="pane-menu">
          <label className="field" htmlFor="mtext">
            Menu or dish, one per line{" "}
            <span className="hint">Dish name, a dash, then the description. A heading goes on its own line and ends with a colon.</span>
          </label>
          <textarea id="mtext" rows={9} spellCheck={false} value={menuText} onChange={(e) => onMenuText(e.target.value)} />
        </div>
      )}

      {mode !== "recipe" && (
        <div className="samples" style={{ marginTop: 12, marginBottom: 0 }}>
          <span className="hint">Made-up samples:</span>
          {mode === "product"
            ? SAMPLES.product.map((s) => (
                <button type="button" className="chip" key={s.id} aria-pressed={pick.product === s.id} onClick={() => onPickProduct(s.id)}>
                  {s.chip}
                </button>
              ))
            : SAMPLES.menu.map((s) => (
                <button type="button" className="chip" key={s.id} aria-pressed={pick.menu === s.id} onClick={() => onPickMenu(s.id)}>
                  {s.chip}
                </button>
              ))}
        </div>
      )}

      {actions && <div className="actions">{actions}</div>}
      {/* The header announces each message. This copy is for someone working down here, so it isn't read out twice. */}
      {status && (
        <p className="status" aria-hidden="true">
          {status}
        </p>
      )}
      {note}
      <p className="hint foot">Results update as you type. Fix anything a lookup or a photo got wrong before you rely on the result.</p>
    </section>
  );
}
