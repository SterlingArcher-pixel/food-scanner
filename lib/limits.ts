/* Size limits the server and the screen both need to know, so each can say when something was left out. */

/** A typed or pasted menu is checked up to this many dishes. Headings and divider lines don't count. */
export const MENU_MAX_LINES = 60;
/** A menu photo is read up to this many dishes. */
export const MENU_PHOTO_DISHES = 40;
/** How many products My kitchen holds. Each open rechecks all of them, so it stays a list a person could read. */
export const KITCHEN_MAX = 60;
