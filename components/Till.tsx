"use client";

import { useEffect, useRef, type ReactNode, type Ref } from "react";
import SoundButton from "@/components/SoundButton";
import { buzz } from "@/lib/effects";
import { quiet, sounds } from "@/lib/sound";

/** How long each kind of paper takes to come out, in seconds. The stylesheet uses the same numbers. */
export const FEED = { quick: 0.9, slow: 7, none: 0 } as const;

/**
 * The receipt machine. Every screen is a piece of paper coming out of it: the paper is the page, and the machine at the foot
 * holds the buttons, so a press and what it does are in one place.
 */
export default function Till({
  paper,
  feed = "quick",
  screen,
  say,
  time,
  busy,
  keys,
  links,
  fine,
  paperRef,
  children,
}: {
  /** Names this piece of paper. A new name feeds a new piece. */
  paper: string;
  /** "slow" is for a photo, which prints while it is being read. */
  feed?: keyof typeof FEED;
  screen?: string;
  /** What the machine is doing, on its own little screen. */
  say: string;
  /** How long it has been doing it. */
  time?: string;
  busy?: boolean;
  /** The big buttons. */
  keys: ReactNode;
  /** Quieter ways on, under them. */
  links?: ReactNode;
  /** The line at the very foot. */
  fine?: ReactNode;
  paperRef?: Ref<HTMLElement>;
  children: ReactNode;
}) {
  // A new piece of paper is a new screen. Focus moves to its heading, or to the box it is asking for, so a screen reader and a
  // keyboard start at the top of it and aren't left on a button that is gone.
  const root = useRef<HTMLDivElement>(null);
  const was = useRef(paper);
  useEffect(() => {
    if (was.current === paper) return;
    was.current = paper;
    const first = root.current?.querySelector<HTMLElement>("[data-first]") ?? root.current?.querySelector<HTMLElement>("h1");
    if (first?.tagName === "H1") first.tabIndex = -1;
    first?.focus({ preventScroll: true });
  }, [paper]);
  useEffect(() => {
    if (feed !== "none") sounds.print(FEED[feed]);
    return quiet;
  }, [paper, feed]);
  return (
    <div
      className="till"
      ref={root}
      data-screen={screen}
      // Every button and printed line that can be tapped feels and sounds like the same machine.
      onClickCapture={(e) => {
        if (!(e.target as Element).closest(".key,.line--tap,.btn,.chip,.opt,summary")) return;
        sounds.key();
        buzz();
      }}
    >
      <main className={"paper paper--" + feed} key={paper} ref={paperRef}>
        <div className="paper__in">{children}</div>
      </main>
      <footer className={"machine" + (busy ? " machine--busy" : "")}>
        <div className="machine__edge" aria-hidden="true" />
        <div className="machine__top">
          {/* Heard from the page's one announced line, so it isn't read out twice. */}
          <div className="lcd" aria-hidden="true">
            <span className="lcd__say">{say}</span>
            {time && <span className="working__time">{time}</span>}
          </div>
          <SoundButton />
        </div>
        <div className="machine__keys">{keys}</div>
        {links && <div className="machine__links">{links}</div>}
        <p className="machine__fine">{fine ?? "Not medical advice."}</p>
      </footer>
    </div>
  );
}

/** What is on one of the machine's big buttons: a drawing, a name and, where it helps, what it is for. */
export function KeyFace({ icon, label, sub }: { icon?: ReactNode; label: string; sub?: string }) {
  return (
    <>
      {icon}
      <b>{label}</b>
      {sub && <small>{sub}</small>}
    </>
  );
}
