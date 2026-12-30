"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { BackIcon } from "@/components/Icons";
import { BRAND } from "@/lib/brand";
import { buzz, wantsMotion } from "@/lib/effects";

/** How the band changes height from one screen to the next. */
const GLIDE = { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" };

/**
 * Every screen: the app's band at the top, what there is to read on white, and the buttons at the foot. The band looks the same
 * everywhere and glides to its new height from one screen to the next. On an answer it has no heading of its own: the answer's card
 * sits on it, and the card's color is the only one that changes.
 */
export default function Screen({
  name,
  screen,
  top,
  onBack,
  backHref,
  head,
  keys,
  say,
  time,
  fine,
  children,
}: {
  /** Names what is on screen. A new name is a new screen. */
  name: string;
  screen: string;
  /** What sits at the top right. */
  top?: ReactNode;
  /** Shows Back at the top left, as a button or as a link to another page. */
  onBack?: () => void;
  backHref?: string;
  /** What is in the band: the screen's one heading. Left out when a card with its own heading sits on the band. */
  head?: ReactNode;
  /** The buttons at the foot. */
  keys?: ReactNode;
  /** What is being waited for, above the buttons, when something runs while an answer stays on screen. */
  say?: string;
  /** How long it has been running. */
  time?: string;
  /** The line at the very foot. */
  fine?: ReactNode;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const band = useRef<HTMLDivElement>(null);
  const height = useRef(0);

  useLayoutEffect(() => {
    const el = band.current;
    if (!el) return;
    const was = height.current;
    height.current = el.offsetHeight;
    if (was && was !== height.current && wantsMotion()) el.animate?.([{ height: was + "px" }, { height: height.current + "px" }], GLIDE);
  }, [name]);

  // Focus moves to a new screen's heading, or to the box it is asking for, so a screen reader and a keyboard start at the top of
  // it and aren't left on a button that is gone.
  const shown = useRef(name);
  useEffect(() => {
    if (shown.current === name) return;
    shown.current = name;
    const first = root.current?.querySelector<HTMLElement>("[data-first]") ?? root.current?.querySelector<HTMLElement>("h1");
    if (first?.tagName === "H1") first.tabIndex = -1;
    first?.focus({ preventScroll: true });
  }, [name]);

  const back = (
    <>
      <BackIcon />
      Back
    </>
  );
  return (
    <div
      className="screen"
      ref={root}
      data-screen={screen}
      // Every button answers a tap the same way.
      onClickCapture={(e) => {
        if ((e.target as Element).closest("button,label,summary,.btn,.row")) buzz();
      }}
    >
      <main className="screen__main">
        <div className={head ? "band" : "band band--behind"} ref={band}>
          <div className="band__in">
            <div className="band__top">
              {onBack && (
                <button type="button" className="back" onClick={onBack}>
                  {back}
                </button>
              )}
              {backHref && (
                <Link className="back" href={backHref}>
                  {back}
                </Link>
              )}
              <span className="band__name">{BRAND.name}</span>
              {top}
            </div>
            {head && (
              <div className="band__head" key={name}>
                {head}
              </div>
            )}
          </div>
        </div>
        <div className="body" key={name}>
          {children}
        </div>
      </main>
      <footer className="dock">
        {say && (
          // Heard from the page's one announced line, so it isn't read out twice.
          <p className="dock__say" aria-hidden="true">
            <span className="dots">{say}</span>
            {time && <span className="time">{time}</span>}
          </p>
        )}
        {keys && <div className="dock__keys">{keys}</div>}
        <p className="dock__fine">{fine ?? "Not medical advice."}</p>
      </footer>
    </div>
  );
}
