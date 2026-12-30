"use client";

import { SoundIcon } from "@/components/Icons";
import { setSound, sounds, useSoundOn } from "@/lib/sound";

/** Turns the machine's sounds off and on. What was chosen is kept on this phone. */
export default function SoundButton() {
  const on = useSoundOn();
  return (
    <button
      type="button"
      className="machine__sound"
      aria-label={on ? "Sound on. Turn it off" : "Sound off. Turn it on"}
      onClick={() => {
        setSound(!on);
        if (!on) sounds.key();
      }}
    >
      <SoundIcon on={on} />
      <span aria-hidden="true">{on ? "Sound on" : "Sound off"}</span>
    </button>
  );
}
