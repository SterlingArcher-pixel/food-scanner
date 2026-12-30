"use client";

import type { ReactNode } from "react";
import { SAMPLES } from "@/lib/rules/data";
import type { EntryMode } from "@/lib/rules/types";
import type { ProductFields } from "@/lib/scan-apply";

/** What is being typed. A barcode number is a way to look a product up, so it has a place of its own. */
export type Typing = EntryMode | "number";

/** The screen's heading. Looking up a barcode number starts over, so it corrects nothing even when the screen was opened to fix an answer. */
export const typingTitle = (t: { number: boolean; fix: boolean }) => (t.fix && !t.number ? "Fix what's here" : "Type it in");

const CHOICES: { id: Typing; label: string }[] = [
  { id: "product", label: "Food label" },
  { id: "menu", label: "Menu or dish" },
  { id: "number", label: "Barcode number" },
];

/**
 * Typing, for anything a camera can't settle. Its name is the one every failed read ends with, "type it in". Nothing is
 * checked until the button at the foot of the screen is pressed.
 */
export default function ScanPanel({
  kind,
  onKind,
  product,
  onProduct,
  menuText,
  onMenuText,
  pick,
  onPickProduct,
  onPickMenu,
  barcode,
  samples = true,
}: {
  kind: Typing;
  onKind: (k: Typing) => void;
  product: ProductFields;
  onProduct: (p: ProductFields) => void;
  menuText: string;
  onMenuText: (t: string) => void;
  pick: { product: string | null; menu: string | null };
  onPickProduct: (id: string) => void;
  onPickMenu: (id: string) => void;
  /** The box for a barcode number. */
  barcode?: ReactNode;
  /** False while an answer is being corrected, when a made-up food would be in the way. */
  samples?: boolean;
}) {
  return (
    <section className="typein" id="entry" aria-label="What to check">
      <div className="choose" role="group" aria-label="What are you typing?">
        {CHOICES.map((c) => (
          <button type="button" className="chip" aria-pressed={kind === c.id} onClick={() => onKind(c.id)} key={c.id}>
            {c.label}
          </button>
        ))}
      </div>

      {kind === "number" ? (
        <div className="pane" id="pane-number">
          {barcode}
        </div>
      ) : kind === "product" ? (
        <div className="pane" id="pane-product">
          <div>
            <label className="field" htmlFor="pname">
              Product name
            </label>
            <input type="text" id="pname" autoComplete="off" value={product.name} onChange={(e) => onProduct({ ...product, name: e.target.value })} />
          </div>
          <div>
            <label className="field" htmlFor="pbrand">
              Brand
            </label>
            <input type="text" id="pbrand" autoComplete="off" value={product.brand} onChange={(e) => onProduct({ ...product, brand: e.target.value })} />
          </div>
          <div>
            <label className="field" htmlFor="ptext">
              Ingredients, as printed <span className="hint">Add lines such as Keep refrigerated or Pasteurized too</span>
            </label>
            <textarea id="ptext" rows={4} spellCheck={false} value={product.text} onChange={(e) => onProduct({ ...product, text: e.target.value })} />
          </div>
        </div>
      ) : (
        <div className="pane" id="pane-menu">
          <div>
            <label className="field" htmlFor="mtext">
              Menu or dish, one per line <span className="hint">Dish name, a dash, then the description. A heading goes on its own line and ends with a colon.</span>
            </label>
            <textarea id="mtext" rows={8} spellCheck={false} value={menuText} onChange={(e) => onMenuText(e.target.value)} />
          </div>
        </div>
      )}

      {samples && kind !== "number" && (
        <div className="samples">
          <span className="hint">Or try a made-up one:</span>
          {kind === "product"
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
    </section>
  );
}
