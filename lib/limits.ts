/* Size limits the server and the screen both need to know, so each can say when something was left out. */

/** A typed or pasted menu is checked up to this many dishes. Headings and divider lines don't count. */
export const MENU_MAX_LINES = 60;
/** A menu photo is read up to this many dishes. */
export const MENU_PHOTO_DISHES = 40;
/** How many products My kitchen holds. Each open rechecks all of them, so it stays a list a person could read. */
export const KITCHEN_MAX = 60;

/**
 * Whether reading a photo, or asking Claude about a menu, needs the site's passcode. Switched off on 28 December 2026
 * while family try the app. Anyone with the address can then spend the owner's Claude key, so the two limits below
 * apply, and the owner's own spend limit in the Claude Console is what truly caps the cost. Set to true to bring it back.
 */
export const PASSCODE_ON: boolean = false;
/** With the passcode off: photos and menu questions together, from one connection in an hour. */
export const READS_PER_HOUR = 20;
/** With the passcode off: photos and menu questions together, from everyone in a day. */
export const READS_PER_DAY = 200;

/** Recipe links the server opens for one connection in an hour, and for everyone in a day. */
export const RECIPES_PER_HOUR = 40;
export const RECIPES_PER_DAY = 1000;
