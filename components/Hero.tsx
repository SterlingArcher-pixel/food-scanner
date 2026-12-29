import type { ReactNode } from "react";
import { BarcodeIcon } from "@/components/Icons";
import type { EntryMode } from "@/lib/rules/types";

/**
 * The top of the page: the app's name, the profile chip, and the open tab's way to start a check. The two cameras do
 * different jobs, so each has its own tab, and its button says what it is for. Nobody should have to find out by trying one.
 */
export default function Hero({
  chip,
  busy,
  tab,
  onScan,
  onProfile,
  photo,
  label,
  status,
  working,
  note,
}: {
  /** What the profile chip says, such as the chosen medication. */
  chip: string;
  busy: boolean;
  /** Which tab is open. */
  tab: EntryMode;
  /** Opens the barcode camera. */
  onScan: () => void;
  /** Reopens the profile questions. */
  onProfile: () => void;
  /** The Photo tab's button. Left out when photo reading is off. */
  photo?: ReactNode;
  /** The Barcode tab's second way in: a photo of the label. Left out when photo reading is off. */
  label?: ReactNode;
  status?: string;
  /** Set while a photo read or a menu question is running: how long it has taken so far, and the way to stop it. */
  working?: { elapsed: string; onCancel: () => void };
  note?: ReactNode;
}) {
  return (
    <header className="hero">
      <div className="hero__band">
        <div className="wrap">
          <div className="hero__row">
            <h1>Food scanner</h1>
            <button type="button" className="hero__chip" onClick={onProfile}>
              <span className="sr">Change your answers: </span>
              {chip}
            </button>
          </div>
          <p className="hero__tag">What are you about to eat?</p>
        </div>
      </div>
      <div className={"hero__actions wrap" + (tab === "menu" && !photo ? " hero__actions--plain" : "")}>
        {tab === "product" ? (
          <div className="choice">
            <button type="button" className="scanbtn" disabled={busy} onClick={onScan} aria-describedby="for-barcode">
              <BarcodeIcon />
              Scan barcode
            </button>
            <span className="choice__for" id="for-barcode">
              Packaged food
            </span>
          </div>
        ) : (
          photo && (
            <div className="choice">
              {photo}
              <span className="choice__for" id="for-photo">
                Plate or menu
              </span>
            </div>
          )
        )}
        {tab === "product" && label}
        {/* Always on the page, so a screen reader announces each new message. Empty means hidden. */}
        <p className="hero__status" role="status">
          {status}
        </p>
        {/* The line above is what gets announced. The moving bar and the seconds show that the read is alive, without a new announcement every second. */}
        {working && (
          <div className="working">
            <div className="working__bar" aria-hidden="true" />
            <div className="working__row">
              <span className="working__time" aria-hidden="true">
                {working.elapsed}
              </span>
              <button type="button" className="btn btn--ghost" onClick={working.onCancel}>
                Cancel
              </button>
            </div>
          </div>
        )}
        {note}
      </div>
    </header>
  );
}
