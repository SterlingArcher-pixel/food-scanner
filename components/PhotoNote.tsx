/** What to keep out of the picture. A photo is sent as it is, so a tray card or a pharmacy label in it would be sent too. */
export const PHOTO_NOTE = "Photograph only the food. Cover names, tray cards and prescription labels.";
/** Where a photo goes. On every screen that takes or reads one. */
export const PHOTO_PRIVACY = "An outside AI service reads your photos. This app doesn't keep them. Your medicines stay on this phone. Not medical advice.";

/** The small print on a screen where a photo can still be taken. */
export function PhotoNote() {
  return (
    <>
      <strong className="dock__note">{PHOTO_NOTE}</strong> {PHOTO_PRIVACY}
    </>
  );
}
