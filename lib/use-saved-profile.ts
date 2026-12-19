"use client";

import { useMemo, useSyncExternalStore } from "react";
import type { Profile } from "@/lib/rules/types";
import { parseProfile, profileSnapshot } from "@/lib/storage";

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}
const none = () => "";

/**
 * The answers saved on this phone, for a page that only shows them. Empty on the server and on the first browser render.
 * It is read again whenever the page comes back into view, so answers changed on the main screen are never shown stale.
 */
export function useSavedProfile(): Profile {
  const raw = useSyncExternalStore(subscribe, profileSnapshot, none);
  return useMemo(() => parseProfile(raw), [raw]);
}
