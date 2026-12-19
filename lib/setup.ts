import type { Profile } from "@/lib/rules/types";
import { MED_IDS, PROFILE_KEY, SETUP_KEY } from "@/lib/storage";

/** A first visit on this phone: nothing chosen, and the first-time questions were never finished or skipped. */
export function needsSetup(profile: Profile, done: boolean): boolean {
  return !done && profile.meds.length === 0 && profile.team.trim() === "";
}

/**
 * Runs in the page's head, before anything is painted. On a first visit it marks the page, and CSS then shows the
 * welcome screen and hides the scanner, so nobody sees one flash into the other. It must decide exactly as needsSetup
 * does on what loadProfile and loadSetupDone return; a test holds the two together.
 */
export const SETUP_BOOT_SCRIPT =
  "try{" +
  `var d=localStorage.getItem(${JSON.stringify(SETUP_KEY)})==="1",p=null;` +
  `try{p=JSON.parse(localStorage.getItem(${JSON.stringify(PROFILE_KEY)})||"null")}catch(e){}` +
  `var k=${JSON.stringify(MED_IDS)},m=p&&Array.isArray(p.meds)?p.meds.filter(function(x){return k.indexOf(x)>-1}).length:0,` +
  `t=p&&typeof p.team==="string"?p.team.trim():"";` +
  `if(!d&&!m&&!t)document.documentElement.setAttribute("data-setup","1")` +
  `}catch(e){document.documentElement.setAttribute("data-setup","1")}`;
