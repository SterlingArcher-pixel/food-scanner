import { createBrowserReaders } from "./browser-fallback";

/**
 * The phone's own readers of the FDA and USDA lists, shared by the scanner and My kitchen.
 * Each keeps a list for an hour, so checking one product and then sixty saved ones downloads it once.
 */
export const phoneReaders = createBrowserReaders();
