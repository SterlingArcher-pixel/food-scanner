/*
 * USDA turns away this app's server (HTTP 403 to cloud hosts) but allows web pages to call its recall service.
 * So when the server couldn't check a source, the phone asks that source itself and matches the list here.
 * The request carries no product: the whole list is read, as on the server.
 */
import { checkRecalls, fdaOngoing, fdaPage, fsisActive } from "./check";
import type { FdaRecord } from "./fda";
import type { FsisRecord } from "./fsis";
import type { ProductRef, SourceResult } from "./match";

export interface BrowserReaders {
  fda(): Promise<FdaRecord[]>;
  usda(): Promise<FsisRecord[]>;
}

/** Keep a list for a while so a second product doesn't download it again. A failed read is not kept. */
function remember<T>(load: () => Promise<T>, ttlMs: number): () => Promise<T> {
  let held: { at: number; value: Promise<T> } | null = null;
  return () => {
    if (!held || Date.now() - held.at > ttlMs) {
      const value = load();
      held = { at: Date.now(), value };
      value.catch(() => {
        if (held && held.value === value) held = null;
      });
    }
    return held.value;
  };
}

export function createBrowserReaders(fetchImpl?: typeof fetch, ttlMs = 60 * 60 * 1000): BrowserReaders {
  return {
    fda: remember(() => fdaOngoing((skip) => fdaPage(skip, { fetchImpl })), ttlMs),
    usda: remember(() => fsisActive(fetchImpl), ttlMs),
  };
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
