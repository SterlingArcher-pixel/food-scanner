import Link from "next/link";
import { kitchenStripKind, type KitchenHeadline } from "@/lib/kitchen";

/** The scanner screen's line about the saved list: how many items, what the recall lists said, and the way in. */
export default function KitchenStrip({ count, headline }: { count: number; headline: KitchenHeadline }) {
  return (
    <div className={"strip kstrip strip--" + kitchenStripKind(headline.kind)}>
      <div className="strip__head">
        <span className="strip__title">My kitchen: {count} saved</span>
        <Link className="kstrip__open" href="/kitchen">
          Open my kitchen
        </Link>
      </div>
      <p className="strip__headline" role="status">
        {headline.text}
      </p>
    </div>
  );
}
