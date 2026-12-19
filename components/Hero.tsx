import type { ReactNode } from "react";
import { BarcodeIcon } from "@/components/Icons";

/** The top of the page: the app's name, the profile chip, and the ways to start a check. */
export default function Hero({
  chip,
  busy,
  onScan,
  onProfile,
  photo,
  status,
  note,
}: {
  /** What the profile chip says, such as the chosen medication. */
  chip: string;
  busy: boolean;
  /** Opens the barcode camera. */
  onScan: () => void;
  /** Reopens the profile questions. */
  onProfile: () => void;
  /** The photo action. Left out when photo reading is off. */
  photo?: ReactNode;
  status?: string;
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
        <button type="button" className="scanbtn" disabled={busy} onClick={onScan}>
          <BarcodeIcon />
          Scan
        </button>
        <div className="hero__more">
          {photo}
          <a className="act" href="#entry">
            Type it in
          </a>
        </div>
        {/* Always on the page, so a screen reader announces each new message. Empty means hidden. */}
        <p className="hero__status" role="status">
          {status}
        </p>
        {note}
      </div>
    </header>
  );
}
