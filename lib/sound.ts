import { useSyncExternalStore } from "react";

/*
 * The receipt machine's sounds. The page makes them itself, so there is no file to load and nothing is sent. They are quiet,
 * they are the same for every answer, and one button turns them off for good.
 */

const KEY = "fs.sound";
const listeners = new Set<() => void>();
let ctx: AudioContext | null = null;
let hiss: AudioBuffer | null = null;
let stopPrint: (() => void) | null = null;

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
  if (!on) quiet();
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

/** Browsers only allow sound that starts from a tap, so the first tap opens it for the ones that come later. Before one, nothing is asked for. */
function open(): AudioContext | null {
  if (!soundOn()) return null;
  if (!ctx && navigator.userActivation && !navigator.userActivation.hasBeenActive) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume();
    if (!hiss) {
      hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = hiss.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return ctx;
  } catch {
    return null;
  }
}

/** A burst of noise through a filter: paper, a print head, a stamp landing. */
function noise(c: AudioContext, at: number, secs: number, freq: number, level: number, type: BiquadFilterType = "bandpass", to = freq): AudioBufferSourceNode {
  const src = c.createBufferSource();
  src.buffer = hiss;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, at);
  f.frequency.linearRampToValueAtTime(to, at + secs);
  f.Q.value = 1.2;
  const g = c.createGain();
  g.gain.setValueAtTime(level, at);
  g.gain.exponentialRampToValueAtTime(0.0008, at + secs);
  src.connect(f).connect(g).connect(c.destination);
  src.start(at, Math.random() * 0.8);
  src.stop(at + secs);
  return src;
}

function tone(c: AudioContext, at: number, secs: number, freq: number, level: number, type: OscillatorType = "sine", to = freq): void {
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  o.frequency.exponentialRampToValueAtTime(to, at + secs);
  const g = c.createGain();
  g.gain.setValueAtTime(level, at);
  g.gain.exponentialRampToValueAtTime(0.0008, at + secs);
  o.connect(g).connect(c.destination);
  o.start(at);
  o.stop(at + secs);
}

/** Stops the printing noise, wherever it is. */
export function quiet(): void {
  stopPrint?.();
  stopPrint = null;
}

export const sounds = {
  /** A key going down. */
  key(): void {
    const c = open();
    if (!c) return;
    noise(c, c.currentTime, 0.035, 1500, 0.09);
    tone(c, c.currentTime, 0.05, 190, 0.05, "triangle", 120);
  },
  /** A barcode was read. */
  beep(): void {
    const c = open();
    if (c) tone(c, c.currentTime, 0.12, 1950, 0.05, "square");
  },
  /** The print head, one tick to a line. */
  print(secs: number): void {
    quiet();
    const c = open();
    if (!c) return;
    const made: AudioBufferSourceNode[] = [];
    for (let t = 0; t < secs; t += 0.052) made.push(noise(c, c.currentTime + t, 0.04, 2300 + (Math.round(t / 0.052) % 3) * 260, 0.045));
    stopPrint = () => made.forEach((s) => s.stop());
  },
  /** Paper torn against the metal edge. */
  tear(): void {
    const c = open();
    if (!c) return;
    noise(c, c.currentTime, 0.3, 1400, 0.16, "bandpass", 5200);
    for (let i = 0; i < 9; i++) noise(c, c.currentTime + i * 0.028, 0.02, 3600, 0.08, "highpass");
  },
  /** The rubber stamp. The same for every flag: it marks that there is one, not how bad it is. */
  stamp(): void {
    const c = open();
    if (!c) return;
    tone(c, c.currentTime, 0.14, 150, 0.22, "sine", 55);
    noise(c, c.currentTime, 0.07, 500, 0.14, "lowpass");
  },
};
