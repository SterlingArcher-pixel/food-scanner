"use client";

import type { ReactNode } from "react";

/** A file picker dressed as a button. On a phone it offers the camera or the photo library. */
export default function PhotoButton({
  id,
  label,
  disabled,
  ghost,
  className,
  icon,
  onFile,
}: {
  id: string;
  label: string;
  disabled?: boolean;
  ghost?: boolean;
  /** Replaces the button look, for the header's lighter actions. */
  className?: string;
  icon?: ReactNode;
  onFile: (file: File) => void;
}) {
  return (
    <span>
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
        {label}
      </label>
    </span>
  );
}
