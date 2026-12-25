"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import KitchenList from "@/components/KitchenList";
import SafetyNotice from "@/components/SafetyNotice";
import { kitchenHeadline, kitchenRows, removeFromKitchen, restoreToKitchen, type KitchenItem } from "@/lib/kitchen";
import { checkedFor } from "@/lib/profile-label";
import { activeRules, coverage } from "@/lib/rules/engine";
import { useInBrowser } from "@/lib/use-in-browser";
import { useKitchenRecalls, useSavedKitchen, writeKitchen } from "@/lib/use-kitchen";
import { useSavedProfile } from "@/lib/use-saved-profile";
import { fmtTime } from "@/lib/when";

/** My kitchen: the products saved on this phone, checked again for recalls and against today's answers. */
export default function KitchenPage() {
  const inBrowser = useInBrowser();
  const items = useSavedKitchen();
  // The answers are read from this phone only to work out the flags. They are never sent anywhere.
  const profile = useSavedProfile();
  const rules = useMemo(() => activeRules(profile), [profile]);
  const { recalls, busy, recheck } = useKitchenRecalls(items);
  // The item just taken off and where it was, so one tap puts it back.
  const [removed, setRemoved] = useState<{ item: KitchenItem; index: number } | null>(null);

  const rows = kitchenRows(items, rules, profile, recalls);
  const headline = kitchenHeadline(items, busy ? { status: "loading" } : recalls, recalls.status === "done" ? fmtTime(recalls.checkedAt) : "");
  const stillGone = removed && !items.some((i) => i.id === removed.item.id) ? removed : null;

  return (
    <>
      <header className="setup__band">
        <div className="wrap pagehead">
          <span className="setup__brand">Food scanner</span>
          <Link className="hero__chip" href="/">
            Back to the scanner
          </Link>
        </div>
      </header>
      <main className="kpage wrap">
        <div>
          <h1>My kitchen</h1>
          <p className="lede">Products you saved. Each one is checked against the FDA and USDA recall lists every time you open the app.</p>
        </div>
        <SafetyNotice />
        {inBrowser ? (
          <>
            {items.length > 0 && <p className="hint">{checkedFor(profile, coverage(rules, profile.meds))}</p>}
            <KitchenList
              rows={rows}
              headline={headline}
              busy={busy}
              removed={stillGone ? [stillGone.item.brand, stillGone.item.name].filter(Boolean).join(" ") : undefined}
              onRemove={(id) => {
                const index = items.findIndex((i) => i.id === id);
                if (index < 0) return;
                setRemoved({ item: items[index], index });
                writeKitchen(removeFromKitchen(items, id));
              }}
              onRetry={recheck}
              onUndo={() => {
                if (!stillGone) return;
                writeKitchen(restoreToKitchen(items, stillGone.item, stillGone.index));
                setRemoved(null);
              }}
            />
          </>
        ) : (
          <p className="hint">Reading the list saved on this phone.</p>
        )}
        <div>
          <h2>What to know about this list</h2>
          <ul className="srcs">
            <li>
              The list is saved on this phone only. Clearing this site&apos;s data erases it, and Safari on an iPhone can erase it by itself after a week
              without a visit.
            </li>
            <li>
              Each item&apos;s brand and name are sent to this site to be matched against the FDA and USDA recall lists. They aren&apos;t stored or logged there.
              Your medications and the ingredient lists never leave this phone.
            </li>
            <li>
              A recall match is on the brand and product name, not on a lot code or a barcode. Compare the lot codes on a match with your package.
            </li>
            <li>No match found only means these two lists had nothing under that brand and name. It says nothing about how the food was stored or handled.</li>
            <li>Flags come from each label as it was on the day you saved it, checked against your answers today. If a recipe changes, scan the product again.</li>
          </ul>
        </div>
      </main>
    </>
  );
}
