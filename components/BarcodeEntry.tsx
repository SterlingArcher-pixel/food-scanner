"use client";

import { useState } from "react";
import BarcodeCamera from "@/components/BarcodeCamera";
import { lookupMessage } from "@/lib/messages";
import { normalizeCode } from "@/lib/product";

/** The typed barcode number. The camera is opened from the header's Scan button, and reads into the same lookup. */
export default function BarcodeEntry({
  busy,
  camera,
  onCamera,
  onPhoto,
  onLookup,
}: {
  busy: boolean;
  camera: boolean;
  onCamera: (open: boolean) => void;
  /** Takes a photo instead, for a plate, a menu or a label. Left out when photo reading is off. */
  onPhoto?: () => void;
  onLookup: (code: string) => void;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");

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
        Barcode number <span className="hint">The digits under the bars</span>
      </label>
      <div className="row">
        <div className="grow">
          <input
            id="barcode"
            inputMode="numeric"
            autoComplete="off"
            value={value}
            onChange={(e) => setValue(e.target.value)}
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
      {camera && (
        <BarcodeCamera
          onCode={(code) => {
            onCamera(false);
            submit(code);
          }}
          onPhoto={onPhoto}
          onClose={() => onCamera(false)}
        />
      )}
    </form>
  );
}
