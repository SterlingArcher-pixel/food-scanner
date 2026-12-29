import type { ReactNode } from "react";
import { BarcodeIcon } from "@/components/Icons";

/**
 * The top of the page: the app's name, the profile chip, and the ways to start a check. The two cameras do different
 * jobs, so each gets its own choice with what it is for under it. Nobody should have to find out by trying one.
 */
export default function Hero({
  chip,
  busy,
  onScan,
  onProfile,
  onRecipe,
  photo,
  status,
  working,
  note,
}: {
  /** What the profile chip says, such as the chosen medication. */
  chip: string;
  busy: boolean;
  /** Opens the barcode camera. */
  onScan: () => void;
  /** Reopens the profile questions. */
  onProfile: () => void;
  /** Opens the recipe tab, with the cursor in its link box. */
  onRecipe?: () => void;
  /** The photo choice's button. Left out when photo reading is off. */
  photo?: ReactNode;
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
      <div className="hero__actions wrap">
        <div className="choices">
          <div className="choice">
            <button type="button" className="scanbtn" disabled={busy} onClick={onScan} aria-describedby="for-barcode">
              <BarcodeIcon />
              Scan barcode
            </button>
            <span className="choice__for" id="for-barcode">
              Packaged food
            </span>
          </div>
          {photo && (
            <div className="choice">
              {photo}
              <span className="choice__for" id="for-photo">
                Plate or menu
              </span>
            </div>
          )}
        </div>
        <div className="hero__more">
          <a className="act" href="#entry">
            Type it in
          </a>
          {onRecipe && (
            <button type="button" className="act" onClick={onRecipe}>
              Recipe link
            </button>
          )}
        </div>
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
