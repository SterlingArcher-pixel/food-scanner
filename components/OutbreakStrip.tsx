import { matchNotices, outbreakHeadline, type Notice } from "@/lib/outbreaks";

export type OutbreakState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; ok: boolean; checkedAt: string; notices: Notice[]; pageUrl: string };

const CDC_FALLBACK = "https://www.cdc.gov/foodborne-outbreaks/active-investigations/index.html";

/** Current CDC outbreak notices that name a food in the product or in any dish. */
export default function OutbreakStrip({ state, time, entries, onCheck }: { state: OutbreakState; time: string; entries: { label: string; text: string }[]; onCheck: () => void }) {
  const title = (
    <div className="strip__head">
      <span className="strip__title">CDC outbreak notices</span>
    </div>
  );
  if (state.status === "idle") {
    return (
      <div className="strip strip--none">
        {title}
        <p className="hint">CDC&apos;s current outbreak notices haven&apos;t been checked yet.</p>
        <div>
          <button type="button" className="btn btn--ghost" onClick={onCheck}>
            Check CDC notices
          </button>
        </div>
      </div>
    );
  }
  if (state.status === "loading") {
    return (
      <div className="strip strip--none">
        {title}
        <p className="strip__headline" role="status">
          Checking CDC&apos;s outbreak notices.
        </p>
      </div>
    );
  }
  const matches = entries.flatMap((e) => matchNotices(state.notices, e.text).map((n) => ({ label: e.label, notice: n })));
  const matchedNotices = new Set(matches.map((m) => m.notice.title)).size;
  const kind = !state.ok || state.notices.length === 0 ? "error" : matchedNotices ? "match" : "none";
  return (
    <div className={"strip strip--" + kind}>
      {title}
      <p className="strip__headline" role="status">
        {outbreakHeadline(state.ok ? "ok" : "error", state.notices.length, matchedNotices, time)}
      </p>
      {matches.map((m) => (
        <div className="hit" key={m.label + m.notice.title}>
          <div>
            <a href={m.notice.url} target="_blank" rel="noreferrer">
              {m.notice.title}
            </a>
          </div>
          <div className="hit__meta">
            Matched {entries.length > 1 ? m.label + " on " : "on "}
            {m.notice.foods.join(", ")}
          </div>
        </div>
      ))}
      <p className="hint">
        A notice covers a whole kind of food, not this exact product.{" "}
        <a href={state.pageUrl || CDC_FALLBACK} target="_blank" rel="noreferrer">
          CDC&apos;s current outbreak list
        </a>
      </p>
    </div>
  );
}
