import Link from "next/link";

/**
 * Under a product's result: keep it in saved foods. The list stays on this phone, and each saved item is checked
 * against the recall lists whenever the app is opened.
 */
export default function SaveToKitchen({
  state,
  message,
  onSave,
}: {
  /** absent: not saved. same: saved exactly as shown. differs: saved, with other label text. */
  state: "absent" | "same" | "differs";
  /** What the last tap did. Empty when nothing has been tapped for this product. */
  message: string;
  onSave: () => void;
}) {
  return (
    <div className="savek">
      {state === "same" ? (
        <p>
          <b>Saved.</b> <Link href="/kitchen">Open saved foods</Link>
        </p>
      ) : (
        <>
          <div>
            <button type="button" className="btn btn--ghost" onClick={onSave}>
              {state === "differs" ? "Update the saved copy" : "Save this food"}
            </button>
          </div>
          <p className="hint">
            {state === "differs" ? "This food is saved with different label text." : "Stays on this phone. Checked for recalls each time you open the app."}
          </p>
        </>
      )}
      {/* Always on the page, so a screen reader announces each new message. Empty means hidden. */}
      <p className="status" role="status">
        {message}
      </p>
    </div>
  );
}
