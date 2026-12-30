"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { BackIcon } from "@/components/Icons";
import { BRAND } from "@/lib/brand";
import { buzz, wantsMotion } from "@/lib/effects";

/**
 * The color of the band at the top. On an answer it is the answer's own color, so it is seen before a word is read. "brand" has the
 * peach slant. "plain" doesn't, for screens about a food in hand: a warm color there should only ever be a warning.
 */
export type Tone = "brand" | "plain" | "avoid" | "check" | "none";

/** How the band changes height from one screen to the next. The stylesheet moves its color over about the same time. */
const GLIDE = { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" };

/**
 * Every screen: a colored band with the one thing to know, what goes with it on white, and the buttons at the foot. The band
 * stays from screen to screen. It changes height and its new color sweeps across, which is the app's one big movement. The words
 * are there from the first moment, so nothing waits for it.
 */
export default function Screen({
  name,
  screen,
  tone = "brand",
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
  tone?: Tone;
  /** What sits at the top right. */
  top?: ReactNode;
  /** Shows Back at the top left, as a button or as a link to another page. */
  onBack?: () => void;
  backHref?: string;
  /** What is in the band: the screen's one heading. */
  head: ReactNode;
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
  // The last color stays under the new one while that sweeps across it.
  const [tones, setTones] = useState({ now: tone, was: tone });
  if (tones.now !== tone) setTones({ now: tone, was: tones.now });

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

  // Phones that color the bar around the page take the band's color, so a warning reaches the very top of the screen.
  useEffect(() => {
    const color = band.current && getComputedStyle(band.current).getPropertyValue("--a").trim();
    if (!color) return;
    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
      if (!m.media || window.matchMedia(m.media).matches) m.content = color;
    });
  }, [tone]);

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
        <div className="band" data-tone={tone} ref={band}>
          <span className="band__color" data-tone={tones.was} aria-hidden="true" />
          <span className="band__color band__color--new" data-tone={tone} key={tone} aria-hidden="true" />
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
            <div className="band__head" key={name}>
              {head}
            </div>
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
