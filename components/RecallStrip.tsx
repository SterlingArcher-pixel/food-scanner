import { recallHeadline } from "@/lib/recalls/headline";
import type { SourceResult } from "@/lib/recalls/match";

export type RecallState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "failed" }
  | { status: "done"; checkedAt: string; results: SourceResult[] };

const BOTH_DOWN: SourceResult[] = [
  { source: "FDA", status: "error" },
  { source: "USDA", status: "error" },
];

/** Possible recall matches for the product in hand. Never says "not recalled". */
export default function RecallStrip({ state, time, onCheck }: { state: RecallState; time: string; onCheck: () => void }) {
  if (state.status === "idle") {
    return (
      <div className="strip strip--none">
        <div className="strip__head">
          <span className="strip__title">Recalls</span>
        </div>
        <p className="hint">Recall lists haven&apos;t been checked for this product yet.</p>
        <div>
          <button type="button" className="btn btn--ghost" onClick={onCheck}>
            Check recalls and notices
          </button>
        </div>
      </div>
    );
  }
  if (state.status === "loading") {
    return (
      <div className="strip strip--none">
        <div className="strip__head">
          <span className="strip__title">Recalls</span>
        </div>
        <p className="strip__headline" role="status">
          Checking FDA and USDA recall lists.
        </p>
      </div>
    );
  }
  const results = state.status === "done" ? state.results : BOTH_DOWN;
  const head = recallHeadline(results, time);
  const hits = results.flatMap((r) => (r.status === "ok" ? r.hits : []));
  return (
    <div className={"strip strip--" + head.kind}>
      <div className="strip__head">
        <span className="strip__title">Recalls</span>
      </div>
      <p className="strip__headline" role="status">
        {head.text}
      </p>
      {hits.map((h) => (
        <div className="hit" key={h.source + h.number + h.title}>
          <div>{h.title}</div>
          {h.reason && <div>Reason: {h.reason}</div>}
          <div className="hit__meta">
            {[h.source, h.classification, h.date, h.number && "Recall " + h.number].filter(Boolean).join(" · ")}{" "}
            <a href={h.url} target="_blank" rel="noreferrer">
              {h.source === "FDA" ? "FDA recall notices" : "USDA recall notices"}
            </a>
          </div>
        </div>
      ))}
      {hits.length > 0 && (
        <>
          <p>Compare the lot code on your package with the notice.</p>
          <p className="hint">A possible match means the brand and product words appear in an open recall. It may be a different size, flavor or lot.</p>
        </>
      )}
      {head.kind !== "match" && <p className="hint">Recall lists aren&apos;t keyed by barcode, so this is a text match on the brand and product name.</p>}
    </div>
  );
}
