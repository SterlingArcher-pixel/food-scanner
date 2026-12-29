"use client";

import { useState } from "react";
import { lookupMessage } from "@/lib/messages";
import { normalizeCode } from "@/lib/product";

/** The typed barcode number. The camera covers the whole screen, so the page holds it, and a scanned number is filled in here. */
export default function BarcodeEntry({
  busy,
  value,
  onValue,
  onLookup,
}: {
  busy: boolean;
  value: string;
  onValue: (v: string) => void;
  onLookup: (code: string) => void;
}) {
  const [error, setError] = useState("");

  const submit = (raw: string) => {
    const code = normalizeCode(raw);
    if (!code) {
      setError(lookupMessage("bad_code"));
      return;
    }
    setError("");
    onValue(code);
    onLookup(code);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit(value);
      }}
    >
      <label className="field" htmlFor="barcode">
        Barcode number <span className="hint">The digits under the bars</span>
      </label>
      <div className="row">
        <div className="grow">
          <input
            id="barcode"
            inputMode="numeric"
            autoComplete="off"
            value={value}
            onChange={(e) => onValue(e.target.value)}
          />
        </div>
        <button type="submit" className="btn" disabled={busy}>
          Look up
        </button>
      </div>
      {error && (
        <p className="status" role="status">
          {error}
        </p>
      )}
    </form>
  );
}
