"use client";

import type { ReactNode } from "react";

/** A file picker dressed as a button. On a phone it offers the camera or the photo library. */
export default function PhotoButton({
  id,
  label,
  disabled,
  ghost,
  className,
  onFile,
}: {
  id: string;
  label: ReactNode;
  disabled?: boolean;
  ghost?: boolean;
  /** Replaces the button look, for the round button and the ones at the foot of the screen. */
  className?: string;
  onFile: (file: File) => void;
}) {
  return (
    <span className="pick">
      <input
        type="file"
        id={id}
        className="sr"
        accept="image/*"
        disabled={disabled}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onFile(file);
        }}
      />
      <label className={className ?? "btn" + (ghost ? " btn--ghost" : "")} htmlFor={id} aria-disabled={disabled || undefined}>
        {label}
      </label>
    </span>
  );
}
