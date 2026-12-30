import Link from "next/link";
import { kitchenStripKind, type KitchenHeadline } from "@/lib/kitchen";

/** The first screen's line about the saved list, when there is something to say: what the recall lists said, and the way in. */
export default function KitchenStrip({ count, headline }: { count: number; headline: KitchenHeadline }) {
  return (
    <div className={"strip kstrip strip--" + kitchenStripKind(headline.kind)}>
      <div className="strip__head">
        <span className="strip__title">Saved foods: {count}</span>
      </div>
      <p className="strip__headline" role="status">
        {headline.text}
      </p>
      <Link className="kstrip__open" href="/kitchen">
        Open saved foods
      </Link>
    </div>
  );
}
