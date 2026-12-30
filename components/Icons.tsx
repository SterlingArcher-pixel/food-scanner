/** Small drawings that sit beside a word. The word carries the meaning, so screen readers skip these. */
const line = {
  "aria-hidden": true,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

export function BarcodeIcon() {
  return (
    <svg aria-hidden="true" width="30" height="25" viewBox="0 0 26 22" fill="currentColor">
      <rect x="0" y="0" width="3" height="22" />
      <rect x="5" y="0" width="1.5" height="22" />
      <rect x="9" y="0" width="4" height="22" />
      <rect x="15" y="0" width="1.5" height="22" />
      <rect x="18.5" y="0" width="3" height="22" />
      <rect x="24" y="0" width="2" height="22" />
    </svg>
  );
}

export function CameraIcon() {
  return (
    <svg {...line} width="22" height="22" strokeWidth="2.2">
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  );
}

/** Back to the last screen. */
export function BackIcon() {
  return (
    <svg {...line} width="12" height="20" viewBox="0 0 12 20" strokeWidth="2.8">
      <path d="M10 2 2 10l8 8" />
    </svg>
  );
}

/** This line leads somewhere. Turned downward, it opens in place. */
export function GoIcon() {
  return (
    <svg {...line} className="go" width="10" height="16" viewBox="0 0 10 16" strokeWidth="2.6">
      <path d="M1.5 1.5 8 8l-6.500 6.500" />
    </svg>
  );
}

/** A stop-sign shape with a bar. */
export function AvoidIcon() {
  return (
    <svg {...line} width="24" height="24" strokeWidth="2.6">
      <path d="M8 2h8l6 6v8l-6 6H8l-6-6V8z" />
      <path d="M8 12h8" />
    </svg>
  );
}

/** A warning triangle. */
export function CheckIcon() {
  return (
    <svg {...line} width="24" height="24" strokeWidth="2.6">
      <path d="M12 3l10 18H2z" />
      <path d="M12 10v5" />
      <path d="M12 18.2v.1" />
    </svg>
  );
}

/** A question mark in a circle. */
export function AskIcon() {
  return (
    <svg {...line} width="24" height="24" strokeWidth="2.6">
      <circle cx="12" cy="12" r="10" />
      <path d="M9.2 9.3a2.9 2.9 0 1 1 4.3 2.5c-.9.5-1.5 1.1-1.5 2.2" />
      <path d="M12 17.6v.1" />
    </svg>
  );
}

/** An open box with an arrow going back into it: this may have to go back. */
export function RecallIcon() {
  return (
    <svg {...line} width="24" height="24" strokeWidth="2.6">
      <path d="M9 5L4 10l5 5" />
      <path d="M4 10h10a6 6 0 0 1 0 12h-3" />
    </svg>
  );
}

export function KeyboardIcon() {
  return (
    <svg {...line} width="30" height="25" strokeWidth="2.2">
      <rect x="1.5" y="5" width="21" height="14" rx="2.5" />
      <path d="M6 9.5v.1M10 9.5v.1M14 9.5v.1M18 9.5v.1M7.5 14.5h9" />
    </svg>
  );
}

/** A plain bar, for an answer with nothing to report. It is not a tick, because nothing was cleared. */
export function NoneIcon() {
  return (
    <svg {...line} width="24" height="24" strokeWidth="3.2">
      <path d="M5 12h14" />
    </svg>
  );
}

export function SoundIcon({ on }: { on: boolean }) {
  return (
    <svg {...line} width="20" height="20" strokeWidth="2.4">
      <path d="M4 9.5v5h3.5L12 18.500V5.500L7.500 9.500z" fill="currentColor" />
      {on ? <path d="M15.500 9a4.200 4.200 0 0 1 0 6M18.300 6.500a8 8 0 0 1 0 11" /> : <path d="M16 9.500l5 5M21 9.500l-5 5" />}
    </svg>
  );
}
