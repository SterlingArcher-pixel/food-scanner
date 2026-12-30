"use client";

import Link from "next/link";
import { useRef, type MouseEvent, type ReactNode } from "react";
import FridgeStage, { type FridgeHandle } from "@/components/FridgeStage";
import { BarcodeIcon, KeyboardIcon } from "@/components/Icons";
import KitchenStrip from "@/components/KitchenStrip";
import { buzz } from "@/lib/fridge-frames";
import { kitchenStripKind, type KitchenHeadline } from "@/lib/kitchen";

/** What is being read, for the screen shown while it is. */
export interface Waiting {
  line: string;
  /** How long it has taken so far. Left out for a barcode, which has no clock. */
  elapsed?: string;
  onCancel: () => void;
}

/**
 * The first screen: a closed fridge with the app's name in magnets, and two keys for the two ways to check a food.
 * Tapping the doors opens them onto My kitchen. While something is being read, the picture moves in on the door.
 */
export default function FridgeHome({
  chip,
  busy,
  photo,
  onScan,
  onProfile,
  onType,
  onLast,
  kitchen,
  waiting,
}: {
  /** What the profile button says, such as the chosen medication. */
  chip: string;
  busy: boolean;
  /** The Photo key. Left out when photo reading is off, and typing takes its place. */
  photo?: ReactNode;
  /** Opens the barcode camera. */
  onScan: () => void;
  /** Reopens the profile questions. */
  onProfile: () => void;
  /** Opens the typing form: a menu or a dish when `menu` is true, a product otherwise. */
  onType: (menu: boolean) => void;
  /** Goes back to the last answer. Left out until there is one. */
  onLast?: () => void;
  /** The saved list, once something is saved. */
  kitchen?: { count: number; headline: KitchenHeadline };
  waiting?: Waiting;
}) {
  const fridge = useRef<FridgeHandle>(null);
  const opened = useRef(false);
  // The doors are a real link, so they work without any of this. The first tap plays the swing and then follows the link.
  const openDoors = (e: MouseEvent<HTMLAnchorElement>) => {
    if (opened.current || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) {
      opened.current = false;
      return;
    }
    e.preventDefault();
    buzz();
    const link = e.currentTarget;
    void fridge.current?.swing("open").then(() => {
      opened.current = true;
      link.click();
    });
  };
  const loud = kitchen && kitchenStripKind(kitchen.headline.kind) !== "none";

  return (
    <FridgeStage as="main" doors="closed" push={!!waiting} ref={fridge}>
      <h1 className="sr">Second Beet</h1>
      {waiting ? (
        <>
        <div className="wait">
          {/* Heard from the one announced line on the page, so it isn't read out twice. */}
          <p className="wait__line" aria-hidden="true">
            {waiting.line}
          </p>
          <div className="working__bar" aria-hidden="true" />
          {waiting.elapsed && (
            <span className="working__time" aria-hidden="true">
              {waiting.elapsed}
            </span>
          )}
        </div>
        <div className="stage__foot">
          <button type="button" className="key key--wide" onClick={waiting.onCancel}>
            Cancel
          </button>
          <p className="home__fine">Not medical advice.</p>
        </div>
        </>
      ) : (
        <>
          <div className="home__top">
            <p>Food flags for people on transplant medicines</p>
            <button type="button" className="hero__chip" onClick={onProfile}>
              <span className="sr">Change your answers: </span>
              {chip}
            </button>
          </div>
          <Link className="home__doors" href="/kitchen" onClick={openDoors}>
            <span className="sr">My kitchen. </span>
            <span className="home__pull">Tap to open
              {kitchen && <small> {kitchen.count} saved</small>}</span>
          </Link>
          <div className="stage__foot home__foot">
            {loud ? <KitchenStrip count={kitchen.count} headline={kitchen.headline} /> : <p className="home__ask">What are you about to eat?</p>}
            <div className="keys">
              <button type="button" className="key" disabled={busy} onClick={onScan}>
                <BarcodeIcon />
                <span>
                  <b>Barcode</b>
                  <small>Packaged food</small>
                </span>
              </button>
              {photo || (
                <button type="button" className="key" disabled={busy} onClick={() => onType(true)}>
                  <KeyboardIcon />
                  <span>
                    <b>Menu or dish</b>
                    <small>Type it in</small>
                  </span>
                </button>
              )}
            </div>
            <p className="home__links">
              <button type="button" onClick={() => onType(false)}>
                Type it in
              </button>
              <Link href="/kitchen">My kitchen</Link>
              {onLast ? (
                <button type="button" onClick={onLast}>
                  Last answer
                </button>
              ) : (
                <Link href="/rules">How it decides</Link>
              )}
            </p>
            <p className="home__fine">
              {photo && <>Photos go to Claude to be read and aren&apos;t stored. Your profile is never sent. </>}Not medical advice.
            </p>
          </div>
        </>
      )}
    </FridgeStage>
  );
}
