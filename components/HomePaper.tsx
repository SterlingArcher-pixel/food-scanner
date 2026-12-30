import type { ReactNode } from "react";
import KitchenStrip from "@/components/KitchenStrip";
import Line from "@/components/Line";
import { BRAND } from "@/lib/brand";
import { kitchenStripKind, type KitchenHeadline } from "@/lib/kitchen";

/** The first piece of paper: the one question, what to do about it, and a few lines to tap. */
export default function HomePaper({
  checking,
  photo,
  saved,
  last,
  onProfile,
  onType,
  onLast,
  onExample,
}: {
  /** What is being checked for, such as the chosen medication. */
  checking: string;
  /** False when photo reading is off. */
  photo: boolean;
  /** The saved list, once something is saved. */
  saved?: { count: number; headline: KitchenHeadline };
  /** The name of the last food checked, while it is still held. */
  last?: string;
  onProfile: () => void;
  onType: () => void;
  onLast: () => void;
  onExample: () => void;
}) {
  const loud = saved && kitchenStripKind(saved.headline.kind) !== "none";
  const lines: ReactNode[] = [
    last && <Line key="last" label="Last answer" value={last} onClick={onLast} />,
    !last && <Line key="example" label="See an example" onClick={onExample} />,
    <Line key="type" label="Type it in" onClick={onType} />,
    <Line key="saved" label="Saved foods" value={saved?.count ?? "None yet"} href="/kitchen" />,
    <Line key="for" label="Your medicines" value={checking} onClick={onProfile} />,
    last && <Line key="example" label="See an example" onClick={onExample} />,
    <Line key="rules" label="How it decides" href="/rules" />,
  ];
  return (
    <>
      <p className="shop">
        <b>{BRAND.name}</b>
        <span>{BRAND.line}</span>
      </p>
      {loud && <KitchenStrip count={saved.count} headline={saved.headline} />}
      <h1 className="tall tall--big">
        <span>What are you about to eat?</span>
      </h1>
      <p className="lead">{photo ? "Scan the barcode or take a photo. Your answer prints right here." : "Scan the barcode or type it in. Your answer prints right here."}</p>
      <nav className="lines lines--nav" aria-label="More">
        {lines}
      </nav>
    </>
  );
}
