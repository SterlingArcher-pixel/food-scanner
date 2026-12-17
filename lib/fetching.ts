/* Shared by the readers of FDA, USDA and CDC. They run on the server, and in the browser as a fallback. */

/** Says who is asking. Some services turn away requests that don't. */
export const USER_AGENT = "food-scanner/0.1 (personal project; +https://github.com/SterlingArcher-pixel/food-scanner)";

/** True when running in a browser tab rather than on the server. */
export const inBrowser = () => typeof window !== "undefined";

/**
 * Request headers. The server names the app. A browser sends its own User-Agent, and adding one there
 * would make it ask the other site for permission first, which these services don't answer.
 */
export function requestHeaders(accept: string): Record<string, string> {
  return inBrowser() ? { Accept: accept } : { Accept: accept, "User-Agent": USER_AGENT };
}

/** A short description of a failure, for the server log. */
export const reason = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e)).slice(0, 200);
