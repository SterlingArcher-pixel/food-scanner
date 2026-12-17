import type { SourceResult } from "./match";

export interface RecallHeadline {
  kind: "match" | "none" | "partial" | "error";
  text: string;
}

/** The one line shown above recall results. An outage is never worded as "no match", and every answer says when it was checked. */
export function recallHeadline(results: SourceResult[], time: string): RecallHeadline {
  const failed = results.filter((r) => r.status === "error").map((r) => r.source);
  const checked = results.filter((r) => r.status === "ok").map((r) => r.source);
  const couldnt = failed.length ? `Couldn't check ${failed.join(" or ")} right now.` : "";
  if (results.some((r) => r.status === "ok" && r.hits.length > 0)) {
    const found = `Possible recall match as of ${time}`;
    return { kind: "match", text: couldnt ? `${found}. ${couldnt}` : found };
  }
  if (!checked.length) return { kind: "error", text: couldnt };
  if (failed.length) {
    return { kind: "partial", text: `No match found in the ${checked.join(" or ")} list as of ${time}. ${couldnt}` };
  }
  return { kind: "none", text: `No match found in ${checked.join(" or ")} lists as of ${time}` };
}
