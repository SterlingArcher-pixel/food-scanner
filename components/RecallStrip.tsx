import { More } from "@/components/Row";
import { recallHeadline } from "@/lib/recalls/headline";
import type { RecallHit, SourceResult } from "@/lib/recalls/match";

export type RecallState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "failed" }
  | { status: "done"; checkedAt: string; results: SourceResult[] };

const BOTH_DOWN: SourceResult[] = [
  { source: "FDA", status: "error" },
  { source: "USDA", status: "error" },
];

const head = (
  <div className="strip__head">
    <span className="strip__title">Recalls</span>
  </div>
);

/** One recall record: its own words, its lot codes and a link to the agency. */
export function Hit({ h }: { h: RecallHit }) {
  return (
    <div className="hit">
      <div>{h.title}</div>
      {h.reason && <div>Reason: {h.reason}</div>}
      {h.unlisted && <div>USDA lists the products only in a PDF. Open the notice to see if yours is on it.</div>}
      {h.codes && !h.unlisted && (
        <div>
          {h.source === "FDA" ? "Lot codes: " : "Packages: "}
          {h.codes}
        </div>
      )}
      <div className="hit__meta">
        {[h.source, h.classification, h.date && "started " + h.date, h.number && "Recall " + h.number].filter(Boolean).join(" · ")}{" "}
        <a href={h.url} target="_blank" rel="noreferrer">
          {h.source === "FDA" ? "FDA recall notices" : "USDA notice"}
        </a>
      </div>
    </div>
  );
}

const hitKey = (h: RecallHit) => h.source + h.number + h.title;

/**
 * What the lists returned for one product, under whatever line introduces it: close matches in full with what to
 * compare, related ones behind a disclosure, and how many were left out. Nothing when no record matched.
 */
export function RecallDetails({ results }: { results: SourceResult[] }) {
  const ok = results.flatMap((r) => (r.status === "ok" ? [r] : []));
  const hits = ok.flatMap((r) => r.hits);
  const near = hits.filter((h) => h.near);
  const related = hits.filter((h) => !h.near);
  const total = ok.reduce((n, r) => n + r.total, 0);
  return (
    <>
      {near.map((h) => (
        <Hit h={h} key={hitKey(h)} />
      ))}
      {near.some((h) => !h.unlisted) && (
        <>
          <p>Compare the lot codes and dates above with your package.</p>
          {near.some((h) => h.barcode) ? (
            <p className="hint">The barcode is the same as yours. A recall often covers only some lots.</p>
          ) : (
            <p className="hint">A possible match means the brand and product words appear in an open recall. It may be a different size, flavor or lot.</p>
          )}
        </>
      )}
      {related.length > 0 && (
        <details className="related">
          <summary>See related recalls</summary>
          <p className="hint">These share the brand or a common food word with your product, started more than five years ago, or don&apos;t name their products.</p>
          {related.map((h) => (
            <Hit h={h} key={hitKey(h)} />
          ))}
        </details>
      )}
      {total > hits.length && (
        <p className="hint">
          Showing the {hits.length} closest of {total}. The FDA and USDA pages list the rest.
        </p>
      )}
    </>
  );
}

/**
 * Possible recall matches for the product in hand. Never says "not recalled".
 * `checkable` is false when the brand and name are too thin to match anything.
 */
export default function RecallStrip({
  state,
  time,
  checkable,
  onCheck,
}: {
  state: RecallState;
  time: string;
  checkable: boolean;
  onCheck: () => void;
}) {
  if (!checkable) {
    return (
      <div className="strip strip--none">
        {head}
        <p className="strip__headline" role="status">
          Add the brand or a fuller product name to check recalls.
        </p>
        <p className="hint">One common word isn&apos;t enough to match a recall, and many recalls print no barcode, so this food hasn&apos;t been checked in full.</p>
      </div>
    );
  }
  if (state.status === "idle") {
    return (
      <div className="strip strip--none">
        {head}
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
        {head}
        <p className="strip__headline" role="status">
          Checking FDA and USDA recall lists.
        </p>
      </div>
    );
  }
  const results = state.status === "done" ? state.results : BOTH_DOWN;
  const line = recallHeadline(results, time);
  const anyDown = results.some((r) => r.status === "error");
  return (
    <div className={"strip strip--" + line.kind}>
      {head}
      <p className="strip__headline" role="status">
        {line.text}
      </p>
      <RecallDetails results={results} />
      {line.kind !== "match" && (
        <More label="What this covers">
          <p>This compares the brand and product name with each open recall, and the barcode if you scanned one. Many recalls don&apos;t print a barcode.</p>
        </More>
      )}
      {anyDown && (
        <div>
          <button type="button" className="btn btn--ghost" onClick={onCheck}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
