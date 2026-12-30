import type { ReactNode } from "react";
import Band from "@/components/Band";
import { BarcodeIcon } from "@/components/Icons";
import TabBar from "@/components/TabBar";
import type { EntryMode } from "@/lib/rules/types";

/**
 * The top of the screen that holds an answer: the name in magnets, the two tabs, and, on a tab with no answer yet, that
 * tab's way to start. The two cameras do different jobs, so each button says what it is for.
 */
export default function CheckTop({
  tab,
  photoOn,
  answered,
  busy,
  photo,
  label,
  status,
  working,
  note,
  onScan,
  onTab,
}: {
  /** Which tab is open. */
  tab: EntryMode;
  /** False when photo reading is off, which leaves typing on the second tab. */
  photoOn: boolean;
  /** True when the open tab has an answer on it. */
  answered: boolean;
  busy: boolean;
  /** The Photo tab's button. Left out when photo reading is off. */
  photo?: ReactNode;
  /** The Barcode tab's second way in: a photo of the label. Left out when photo reading is off. */
  label?: ReactNode;
  status?: string;
  /** Set while a question is running: how long it has taken so far, and the way to stop it. */
  working?: { elapsed: string; onCancel: () => void };
  note?: ReactNode;
  /** Opens the barcode camera. */
  onScan: () => void;
  onTab: (t: EntryMode) => void;
}) {
  return (
    <header className="top">
      <Band heading>
        <TabBar tab={tab} photo={photoOn} onTab={onTab} />
      </Band>
      <div className="top__actions wrap">
        {!answered &&
          (tab === "product" ? (
            <div className="choice">
              <button type="button" className="key" disabled={busy} onClick={onScan}>
                <BarcodeIcon />
                <span>
                  <b>Scan barcode</b>
                  <small>Packaged food</small>
                </span>
              </button>
              {label}
            </div>
          ) : (
            photo && <div className="choice">{photo}</div>
          ))}
        {/* The page has one announced line, off screen. This is the same line for the eye. Empty means hidden.
            With an answer up it goes under the answer instead, so the answer comes first. */}
        <p className="hero__status" aria-hidden="true">
          {(!answered || working) && status}
        </p>
        {working && (
          <div className="working">
            <div className="working__bar" aria-hidden="true" />
            <div className="working__row">
              <span className="working__time" aria-hidden="true">
                {working.elapsed}
              </span>
              <button type="button" className="btn" onClick={working.onCancel}>
                Cancel
              </button>
            </div>
          </div>
        )}
        {!answered && note}
      </div>
    </header>
  );
}
