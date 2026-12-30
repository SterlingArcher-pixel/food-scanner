import type { SourceResult } from "./match";

export interface RecallHeadline {
  /** related: open recalls share the brand or an everyday word, and none looks like this product. */
  kind: "match" | "related" | "none" | "partial" | "error";
  text: string;
}

/** The one line shown above recall results. An outage is never worded as "no match", and every answer says when it was checked. */
export function recallHeadline(results: SourceResult[], time: string): RecallHeadline {
  const failed = results.filter((r) => r.status === "error").map((r) => r.source);
  const checked = results.filter((r) => r.status === "ok").map((r) => r.source);
  const couldnt = failed.length ? `Couldn't check ${failed.join(" or ")} right now.` : "";
  const ok = results.flatMap((r) => (r.status === "ok" ? [r] : []));
  if (ok.some((r) => r.hits.some((h) => h.near))) {
    // Even the same barcode is only a possible match: a recall often covers some lots and not others.
    const same = ok.some((r) => r.hits.some((h) => h.near && h.barcode));
    const found = same ? `This barcode is printed in an open recall, as of ${time}` : `Possible recall match as of ${time}`;
    return { kind: "match", text: couldnt ? `${found}. ${couldnt}` : found };
  }
  const related = ok.reduce((n, r) => n + r.total, 0);
  if (related) {
    const where = failed.length ? ` in the ${checked.join(" or ")} list` : "";
    const count = related === 1 ? "1 open recall looks related." : `${related} open recalls look related.`;
    return { kind: "related", text: [`No close match${where} as of ${time}.`, count, couldnt].filter(Boolean).join(" ") };
  }
  if (!checked.length) return { kind: "error", text: couldnt };
  if (failed.length) {
    return { kind: "partial", text: `No match found in the ${checked.join(" or ")} list as of ${time}. ${couldnt}` };
  }
  return { kind: "none", text: `No match found in ${checked.join(" or ")} lists as of ${time}` };
}
