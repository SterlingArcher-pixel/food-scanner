/*
 * USDA turns away this app's server (HTTP 403 to cloud hosts) but allows web pages to call its recall service.
 * So when the server couldn't check a source, the phone asks that source itself and matches the list here.
 * The request carries no product: the whole list is read, as on the server.
 */
import { checkRecalls, fdaOngoing, fdaPage, fsisActive } from "./check";
import type { FdaRecord } from "./fda";
import type { FsisRecord } from "./fsis";
import type { ProductRef, SourceName, SourceResult } from "./match";

export interface BrowserReaders {
  fda(): Promise<FdaRecord[]>;
  usda(): Promise<FsisRecord[]>;
  /** When the list a reader is holding was downloaded, in milliseconds. Undefined when it holds none. */
  heldSince?(source: SourceName): number | undefined;
}

/** Keep a list for a while so a second product doesn't download it again. A failed read is not kept. */
function remember<T>(load: () => Promise<T>, ttlMs: number): { read: () => Promise<T>; since: () => number | undefined } {
  let held: { at: number; value: Promise<T>; done: boolean } | null = null;
  return {
    read: () => {
      if (!held || Date.now() - held.at > ttlMs) {
        const value = load();
        const mine = { at: Date.now(), value, done: false };
        held = mine;
        value.then(
          () => {
            mine.done = true;
          },
          () => {
            if (held === mine) held = null;
          },
        );
      }
      return held.value;
    },
    // The time the download was asked for, so it is never later than the data.
    since: () => (held && held.done ? held.at : undefined),
  };
}

export function createBrowserReaders(fetchImpl?: typeof fetch, ttlMs = 60 * 60 * 1000): BrowserReaders {
  const fda = remember(() => fdaOngoing((skip) => fdaPage(skip, { fetchImpl })), ttlMs);
  const usda = remember(() => fsisActive(fetchImpl), ttlMs);
  return { fda: fda.read, usda: usda.read, heldSince: (source) => (source === "FDA" ? fda.since() : usda.since()) };
}

/**
 * The times of the data behind one product's answer, in milliseconds: the server's time for each list the server read,
 * and the phone's download time for each list the phone supplied in its place.
 */
export function dataTimes(serverAt: string, fromServer: SourceResult[], results: SourceResult[], readers: BrowserReaders): number[] {
  const times: number[] = [];
  const server = Date.parse(serverAt);
  for (const r of results) {
    if (r.status !== "ok") continue;
    const before = fromServer.find((x) => x.source === r.source);
    const t = before && before.status === "ok" ? server : readers.heldSince?.(r.source);
    if (typeof t === "number" && Number.isFinite(t)) times.push(t);
  }
  return times;
}

/** The time to print after "as of": the oldest data used, so the line never claims a fresher check than was made. `now` when nothing dates it. */
export function asOf(serverAt: string, fromServer: SourceResult[], results: SourceResult[], readers: BrowserReaders, now: string): string {
  const times = dataTimes(serverAt, fromServer, results, readers);
  return times.length ? new Date(Math.min(...times)).toISOString() : now;
}

const down = (): Promise<never> => Promise.reject(new Error("not asked"));

/** Replace each source the server couldn't check with the phone's own check. A source that still fails stays an error. */
export async function fillFromBrowser(results: SourceResult[], product: ProductRef, readers: BrowserReaders): Promise<SourceResult[]> {
  const failed = (source: "FDA" | "USDA") => results.some((r) => r.source === source && r.status === "error");
  if (!failed("FDA") && !failed("USDA")) return results;
  const [fda, usda] = await checkRecalls(product, {
    fda: failed("FDA") ? readers.fda : down,
    fsis: failed("USDA") ? readers.usda : down,
  });
  return results.map((r) => {
    if (r.status !== "error") return r;
    const mine = r.source === "FDA" ? fda : usda;
    return mine.status === "ok" ? mine : r;
  });
}
