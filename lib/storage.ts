/* What the phone remembers. Everything here stays in the browser; nothing is sent to a server. */
import { MEDS } from "@/lib/rules/data";
import type { MedId, Profile } from "@/lib/rules/types";

const PROFILE_KEY = "fs.profile";
const PASSCODE_KEY = "fs.passcode";
const MED_IDS: MedId[] = MEDS.map((m) => m.id);

function store(): Storage | null {
  try {
    return (globalThis as { localStorage?: Storage }).localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadProfile(): Profile {
  try {
    const raw = store()?.getItem(PROFILE_KEY);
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

export function saveProfile(p: Profile): void {
  try {
    store()?.setItem(PROFILE_KEY, JSON.stringify({ meds: p.meds, team: p.team }));
  } catch {
    // storage can be full or blocked; the app works without it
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
