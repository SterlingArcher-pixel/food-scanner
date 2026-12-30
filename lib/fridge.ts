/**
 * The pictures behind the home screen and My kitchen: one kitchen fridge, from doors shut (0) to doors open (19).
 * They were rendered for this app. The folder's number changes when the pictures do, because phones keep them for a year.
 */
const FOLDER = "/fridge/v1/";
export const FRAMES = 20;
/** How long each picture shows while the doors swing. */
export const FRAME_MS = 48;
/** The whole swing. */
export const swingMs = (FRAMES - 1) * FRAME_MS;

export type Doors = "open" | "closed";

export const framePath = (i: number): string => `${FOLDER}${String(i).padStart(2, "0")}.webp`;
/** The picture shown while the doors are still. */
export const restPath = (doors: Doors): string => framePath(doors === "open" ? FRAMES - 1 : 0);

/** Which picture to show this long into a swing. A phone that falls behind skips pictures and still ends on time. */
export function frameAt(elapsed: number, to: Doors): number {
  const step = Math.min(FRAMES - 1, Math.max(0, Math.floor(elapsed / FRAME_MS)));
  return to === "open" ? step : FRAMES - 1 - step;
}
