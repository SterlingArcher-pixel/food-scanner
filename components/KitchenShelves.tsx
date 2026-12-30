"use client";

import Link from "next/link";
import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import FridgeStage, { type FridgeHandle } from "@/components/FridgeStage";
import { AvoidIcon, CheckIcon, RecallIcon } from "@/components/Icons";
import { buzz } from "@/lib/fridge-frames";
import type { KitchenHeadline, KitchenRow } from "@/lib/kitchen";
import { shelfTags, type TagKind } from "@/lib/shelf";

const ICON: Partial<Record<TagKind, ReactNode>> = { recall: <RecallIcon />, avoid: <AvoidIcon />, check: <CheckIcon /> };

/** Down to a card in the list under the picture, with the keyboard's place moved there too. */
const goTo = (id: string) => (e: MouseEvent) => {
  const to = document.getElementById(id);
  if (!to) return;
  e.preventDefault();
  to.scrollIntoView({ block: "start" });
  to.focus({ preventScroll: true });
};

/**
 * The open fridge. Each saved food is a tag on a shelf edge, what matters most on the top shelf, and a tap says why.
 * The food in the picture is only a picture, so a tag never sits on one thing in it.
 */
export default function KitchenShelves({
  ready,
  rows,
  headline,
}: {
  /** False until the list saved on this phone has been read. */
  ready: boolean;
  rows: KitchenRow[];
  headline: KitchenHeadline;
}) {
  const fridge = useRef<FridgeHandle>(null);
  const closed = useRef(false);
  const [picked, setPicked] = useState("");
  const { tags, more } = shelfTags(rows);
  const tag = tags.find((t) => t.id === picked);

  // A real link home. The first tap shuts the doors and then follows it.
  const closeDoors = (e: MouseEvent<HTMLAnchorElement>) => {
    if (closed.current || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      closed.current = false;
      return;
    }
    e.preventDefault();
    buzz();
    const link = e.currentTarget;
    void fridge.current?.swing("closed").then(() => {
      buzz([10, 30, 22]);
      closed.current = true;
      link.click();
    });
  };

  return (
    <FridgeStage doors="open" ref={fridge}>
      <h1 className="shelf__title">My kitchen</h1>
      {tags.length > 0 && (
        <ul className="shelf" aria-label="Saved foods">
          {tags.map((t, i) => (
            <li key={t.id} data-row={Math.floor(i / 3)} data-col={i % 3} style={{ animationDelay: `${i * 0.04}s` }}>
              <button
                type="button"
                className={"tag tag--" + t.kind}
                aria-pressed={t.id === picked}
                onClick={() => {
                  buzz(8);
                  setPicked(t.id === picked ? "" : t.id);
                }}
              >
                <span className="tag__name">{t.short}</span>
                <span className="sr">: </span>
                <span className="tag__word">
                  {ICON[t.kind]}
                  {t.word}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="stage__foot shelf__panel">
        {/* Announced when a tag is tapped. The line about recalls is announced from the list below, so it isn't read out twice. */}
        <div className="shelf__say" aria-live="polite">
          {tag && (
            <>
              <p>
                <b>
                  {tag.name}: {tag.word}
                </b>
              </p>
              <p>
                {tag.why}{" "}
                <a href={"#" + tag.card} onClick={goTo(tag.card)}>
                  See the details
                </a>
              </p>
            </>
          )}
        </div>
        {!tag && (
          <div className="shelf__say">
            {!ready ? (
              <p>Reading the list saved on this phone.</p>
            ) : rows.length === 0 ? (
              <p>
                <b>Nothing saved yet.</b> Check a packaged food, then tap Save to my kitchen.
              </p>
            ) : (
              <>
                <p>
                  <b>Tap a tag to see why.</b>
                </p>
                <p>
                  {headline.text}{" "}
                  <a href="#kitchen-list" onClick={goTo("kitchen-list")}>
                    {more > 0 ? `${more} more in the full list` : "See the full list"}
                  </a>
                </p>
              </>
            )}
          </div>
        )}
        <Link className="key key--wide" href="/" onClick={closeDoors}>
          Close the fridge
        </Link>
        <p className="home__fine">Not medical advice.</p>
      </div>
    </FridgeStage>
  );
}
