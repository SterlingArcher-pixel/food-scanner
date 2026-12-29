"use client";

import type { ReactNode } from "react";
import { SAMPLES } from "@/lib/rules/data";
import type { EntryMode } from "@/lib/rules/types";
import type { ProductFields } from "@/lib/scan-apply";

/**
 * Typing, folded away until someone wants it: a product on the Barcode tab, a menu or a dish on the Photo tab. Its name
 * is the one every failed read ends with, "type it in".
 */
export default function ScanPanel({
  mode,
  open,
  onOpen,
  product,
  onProduct,
  menuText,
  onMenuText,
  pick,
  onPickProduct,
  onPickMenu,
  barcode,
  note,
}: {
  mode: EntryMode;
  open: boolean;
  onOpen: (open: boolean) => void;
  product: ProductFields;
  onProduct: (p: ProductFields) => void;
  menuText: string;
  onMenuText: (t: string) => void;
  pick: { product: string | null; menu: string | null };
  onPickProduct: (id: string) => void;
  onPickMenu: (id: string) => void;
  barcode?: ReactNode;
  note?: ReactNode;
}) {
  return (
    <details className="card scan" id="entry" open={open} onToggle={(e) => onOpen(e.currentTarget.open)}>
      <summary>
        <h2 id="h-scan">Type it in</h2>
        <span className="hint">{mode === "product" ? "Barcode number or ingredients" : "A menu or a dish"}</span>
      </summary>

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
      ) : (
        <div className="pane" id="pane-menu">
          <label className="field" htmlFor="mtext">
            Menu or dish, one per line{" "}
            <span className="hint">Dish name, a dash, then the description. A heading goes on its own line and ends with a colon.</span>
          </label>
          <textarea id="mtext" rows={9} spellCheck={false} value={menuText} onChange={(e) => onMenuText(e.target.value)} />
        </div>
      )}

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

      {note}
      <p className="hint foot">The result is under this form and updates as you type. Fix anything a lookup or a photo got wrong before you rely on it.</p>
    </details>
  );
}
