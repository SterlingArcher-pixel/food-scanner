"use client";

import { SoundIcon } from "@/components/Icons";
import { beep, setSound, useSoundOn } from "@/lib/sound";

/** Turns the scan beep off and on. What was chosen is kept on this phone. */
export default function SoundButton() {
  const on = useSoundOn();
  return (
    <button
      type="button"
      className="tag"
      aria-label={on ? "Beep on. Turn it off" : "Beep off. Turn it on"}
      onClick={() => {
        setSound(!on);
        if (!on) beep();
      }}
    >
      <SoundIcon on={on} />
      <span aria-hidden="true">{on ? "Beep on" : "Beep off"}</span>
    </button>
  );
}
