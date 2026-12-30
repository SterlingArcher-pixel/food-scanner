import { useSyncExternalStore } from "react";

/**
 * Whether the screen that holds an answer is open, kept in the page's address so the phone's Back goes to the fridge and
 * not out of the app. An answer lives in this page's memory, so an address left over from an earlier visit opens the fridge.
 */
const HASH = "#answer";
let ours = false;
const listeners = new Set<() => void>();

const isOpen = (): boolean => ours && window.location.hash === HASH;

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("popstate", onChange);
  };
}

export function openAnswer(): void {
  if (isOpen()) return;
  if (window.location.hash === HASH) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  ours = true;
  window.history.pushState(null, "", HASH);
  listeners.forEach((fn) => fn());
}

/** Goes back to the fridge, the same way the phone's own Back does. */
export function closeAnswer(): void {
  if (isOpen()) window.history.back();
}

export const answerIsOpen = isOpen;
export const useAnswerOpen = (): boolean => useSyncExternalStore(subscribe, isOpen, () => false);
