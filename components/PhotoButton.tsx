"use client";

import type { ReactNode } from "react";

/** A file picker dressed as a button. On a phone it offers the camera or the photo library. */
export default function PhotoButton({
  id,
  label,
  sub,
  disabled,
  ghost,
  className,
  icon,
  onFile,
}: {
  id: string;
  label: string;
  /** What it is for, in a smaller line under the label. Used on the big keys. */
  sub?: string;
  disabled?: boolean;
  ghost?: boolean;
  /** Replaces the button look, for the big keys. */
  className?: string;
  icon?: ReactNode;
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
        {icon}
        {sub ? (
          <span>
            <b>{label}</b>
            <small>{sub}</small>
          </span>
        ) : (
          label
        )}
      </label>
    </span>
  );
}
