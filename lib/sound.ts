import { useSyncExternalStore } from "react";

/*
 * The one sound: a short beep when a barcode is read, so nobody has to watch the screen while lining up a package. The page
 * makes it itself, so there is no file to load and nothing is sent. It never plays for an answer, and one button turns it off for good.
 */

const KEY = "fs.sound";
const listeners = new Set<() => void>();
let ctx: AudioContext | null = null;

const store = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};
/** What the button was last set to, when the phone won't keep it. */
let held: boolean | null = null;
export const soundOn = (): boolean => {
  if (held !== null) return held;
  try {
    return store()?.getItem(KEY) !== "off";
  } catch {
    return true;
  }
};

export function setSound(on: boolean): void {
  held = on;
  try {
    store()?.setItem(KEY, on ? "on" : "off");
  } catch {
    // It still holds until the page is closed.
  }
  listeners.forEach((fn) => fn());
}

export const useSoundOn = (): boolean =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    soundOn,
    () => true,
  );

/** Browsers only allow sound that a tap has opened. Called by the tap that opens the camera, so the beep that follows is allowed. */
export function openSound(): AudioContext | null {
  if (!soundOn()) return null;
  if (!ctx && navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Two quick notes, the second higher. */
const NOTES = [
  [0, 880],
  [0.075, 1320],
] as const;

/** A barcode was read. */
export function beep(): void {
  const c = openSound();
  if (!c) return;
  for (const [after, freq] of NOTES) {
    const at = c.currentTime + after;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = "triangle";
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0008, at);
    g.gain.exponentialRampToValueAtTime(0.14, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, at + 0.13);
    o.connect(g).connect(c.destination);
    o.start(at);
    o.stop(at + 0.14);
  }
}
