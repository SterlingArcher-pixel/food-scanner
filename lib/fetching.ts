/* Shared by the server-side readers of FDA, USDA and CDC. */

/** Says who is asking. Some services turn away requests that don't. */
export const USER_AGENT = "food-scanner/0.1 (personal project; +https://github.com/SterlingArcher-pixel/food-scanner)";

/** A short description of a failure, for the server log. */
export const reason = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 200);
