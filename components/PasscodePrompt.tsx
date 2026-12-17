"use client";

import { useState } from "react";

/** Asked once before the first photo read. The passcode is kept on this phone and protects the owner's Claude key. */
export default function PasscodePrompt({ message, onSubmit, onCancel }: { message?: string; onSubmit: (passcode: string) => void; onCancel: () => void }) {
  const [value, setValue] = useState("");
  return (
    <div className="dialog" role="dialog" aria-labelledby="h-passcode">
      <form
        className="card dialog__box"
        onSubmit={(e) => {
          e.preventDefault();
          if (value) onSubmit(value);
        }}
      >
        <h2 id="h-passcode">Passcode</h2>
        <p className="hint">Photo reading uses the site owner&apos;s Claude account, so it asks for a passcode once. It stays on this phone.</p>
        {message && (
          <p className="status" role="status">
            {message}
          </p>
        )}
        <label className="field" htmlFor="passcode">
          Passcode
        </label>
        <input id="passcode" type="password" autoComplete="off" autoFocus value={value} onChange={(e) => setValue(e.target.value)} />
        <div className="row">
          <button type="submit" className="btn" disabled={!value}>
            Continue
          </button>
          <button type="button" className="btn btn--ghost" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
