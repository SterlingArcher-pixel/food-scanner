"use client";

import { useState } from "react";
import { lookupMessage } from "@/lib/messages";
import { normalizeCode } from "@/lib/product";

/** The form that the button at the foot of the screen sends while a barcode number is being typed. */
export const BARCODE_FORM = "barcode-form";

/** The typed barcode number, for a barcode the camera can't read. */
export default function BarcodeEntry({ value, onValue, onLookup }: { value: string; onValue: (v: string) => void; onLookup: (code: string) => void }) {
  const [error, setError] = useState("");
  return (
    <form
      id={BARCODE_FORM}
      onSubmit={(e) => {
        e.preventDefault();
        const code = normalizeCode(value);
        if (!code) return setError(lookupMessage("bad_code"));
        setError("");
        onValue(code);
        onLookup(code);
      }}
    >
      <label className="field" htmlFor="barcode">
        Barcode number <span className="hint">The digits under the bars</span>
      </label>
      <input id="barcode" inputMode="numeric" autoComplete="off" value={value} onChange={(e) => onValue(e.target.value)} />
      {/* On the page from the start, so a screen reader announces it. Empty means hidden. */}
      <p className="status" role="status">
        {error}
      </p>
    </form>
  );
}
