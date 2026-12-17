"use client";

import { useState } from "react";
import BarcodeCamera from "@/components/BarcodeCamera";
import { lookupMessage } from "@/lib/messages";
import { normalizeCode } from "@/lib/product";

export default function BarcodeEntry({ busy, onLookup }: { busy: boolean; onLookup: (code: string) => void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [camera, setCamera] = useState(false);

  const submit = (raw: string) => {
    const code = normalizeCode(raw);
    if (!code) {
      setError(lookupMessage("bad_code"));
      return;
    }
    setError("");
    setValue(code);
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
        Barcode number
      </label>
      <div className="row">
        <div className="grow">
          <input
            id="barcode"
            inputMode="numeric"
            autoComplete="off"
            placeholder="The digits under the bars"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
        </div>
        <button type="submit" className="btn" disabled={busy}>
          Look up
        </button>
        <button type="button" className="btn btn--ghost" disabled={busy} onClick={() => setCamera(true)}>
          Scan with camera
        </button>
      </div>
      {error && (
        <p className="status" role="status">
          {error}
        </p>
      )}
      {camera && (
        <BarcodeCamera
          onCode={(code) => {
            setCamera(false);
            submit(code);
          }}
          onClose={() => setCamera(false)}
        />
      )}
    </form>
  );
}
