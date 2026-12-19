"use client";

import { useSyncExternalStore } from "react";

const noSubscribe = () => () => {};

/** False on the server and during the first browser render, true after. Saved values can only be read once it is true. */
export function useInBrowser(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}
