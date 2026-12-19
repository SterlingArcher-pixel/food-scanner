/* What the phone remembers. Everything here stays in the browser; nothing is sent to a server. */
import { MEDS } from "@/lib/rules/data";
import type { MedId, Profile } from "@/lib/rules/types";

export const PROFILE_KEY = "fs.profile";
export const SETUP_KEY = "fs.setup";
const PASSCODE_KEY = "fs.passcode";
export const MED_IDS: MedId[] = MEDS.map((m) => m.id);

function store(): Storage | null {
  try {
    return (globalThis as { localStorage?: Storage }).localStorage ?? null;
  } catch {
    return null;
  }
}

/** The saved answers exactly as stored, or "" when there are none or the store is blocked. A page compares this to notice a change. */
export function profileSnapshot(): string {
  try {
    return store()?.getItem(PROFILE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function parseProfile(raw: string): Profile {
  try {
    const p = raw ? JSON.parse(raw) : null;
    if (p && typeof p === "object") {
      return {
        meds: Array.isArray(p.meds) ? MED_IDS.filter((m) => p.meds.includes(m)) : [],
        team: typeof p.team === "string" ? p.team.slice(0, 4000) : "",
      };
    }
  } catch {
    // fall through to an empty profile
  }
  return { meds: [], team: "" };
}

export function loadProfile(): Profile {
  return parseProfile(profileSnapshot());
}

export function saveProfile(p: Profile): void {
  try {
    store()?.setItem(PROFILE_KEY, JSON.stringify({ meds: p.meds, team: p.team }));
  } catch {
    // storage can be full or blocked; the app works without it
  }
}

/** True once the first-time questions were finished or skipped on this phone. */
export function loadSetupDone(): boolean {
  try {
    return store()?.getItem(SETUP_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveSetupDone(): void {
  try {
    store()?.setItem(SETUP_KEY, "1");
  } catch {
    // see saveProfile
  }
}

export function loadPasscode(): string {
  try {
    return store()?.getItem(PASSCODE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function savePasscode(s: string): void {
  try {
    if (s) store()?.setItem(PASSCODE_KEY, s);
    else store()?.removeItem(PASSCODE_KEY);
  } catch {
    // see saveProfile
  }
}
