import type { ReactNode } from "react";
import KitchenStrip from "@/components/KitchenStrip";
import Row from "@/components/Row";
import { kitchenStripKind, type KitchenHeadline } from "@/lib/kitchen";

/** Under the question on the first screen: the two ways to check a food, then a few quiet lines. */
export default function Home({
  ways,
  saved,
  last,
  onType,
  onLast,
  onExample,
}: {
  /** The two round buttons. */
  ways: ReactNode;
  /** The saved list, once something is saved. */
  saved?: { count: number; headline: KitchenHeadline };
  /** The name of the last food checked, while it is still held. */
  last?: string;
  onType: () => void;
  onLast: () => void;
  onExample: () => void;
}) {
  const loud = saved && kitchenStripKind(saved.headline.kind) !== "none";
  return (
    <>
      <div className="ways">{ways}</div>
      {loud && <KitchenStrip count={saved.count} headline={saved.headline} />}
      <nav className="rows" aria-label="More">
        {last ? <Row label="Last answer" value={last} onClick={onLast} /> : <Row label="See an example" onClick={onExample} />}
        <Row label="Type it in" onClick={onType} />
        <Row label="Saved foods" value={saved?.count ?? "None yet"} href="/kitchen" />
        <Row label="How it decides" href="/rules" />
      </nav>
    </>
  );
}

/** What is on one of the round buttons, and what it is for, under it. The whole of it can be tapped. */
export function WayFace({ icon, label, sub }: { icon: ReactNode; label: string; sub: string }) {
  return (
    <>
      <span className="round">
        {icon}
        <b>{label}</b>
      </span>
      <small>{sub}</small>
    </>
  );
}
