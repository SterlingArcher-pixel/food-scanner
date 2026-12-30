import { More } from "@/components/Row";
import { matchNotices, outbreakHeadline, RECENT_MONTHS, type Notice } from "@/lib/outbreaks";

export type OutbreakState =
  | { status: "loading" }
  | { status: "done"; ok: boolean; checkedAt: string; notices: Notice[]; pageUrl: string };

const CDC_FALLBACK = "https://www.cdc.gov/foodborne-outbreaks/outbreaks/index.html";

const describe = (n: Notice) => [n.germ, n.when].filter(Boolean).join(", ");

/**
 * CDC outbreak notices from the last six months that name a food in the product or in any dish.
 * Every recent notice is also listed, since a text match can miss one.
 * `nameOnly` is set when a product has no ingredient list on file, so only its name could be compared.
 */
export default function OutbreakStrip({
  state,
  time,
  entries,
  nameOnly,
  onCheck,
}: {
  state: OutbreakState;
  time: string;
  entries: { label: string; name: string; text: string }[];
  nameOnly: boolean;
  onCheck: () => void;
}) {
  const title = (
    <div className="strip__head">
      <span className="strip__title">CDC outbreak notices</span>
    </div>
  );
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
  const matches = entries.flatMap((e) => matchNotices(state.notices, e.name, e.text).map((n) => ({ label: e.label, notice: n })));
  const matched = new Set(matches.map((m) => m.notice.url + m.notice.food));
  const kind = !state.ok ? "error" : matched.size ? "match" : "none";
  const others = state.notices.filter((n) => !matched.has(n.url + n.food));
  return (
    <div className={"strip strip--" + kind}>
      {title}
      <p className="strip__headline" role="status">
        {outbreakHeadline(state.ok ? "ok" : "error", state.notices.length, matched.size, time, nameOnly)}
      </p>
      {matches.map((m) => (
        <div className="hit" key={m.label + m.notice.url + m.notice.food}>
          <div>
            <a href={m.notice.url} target="_blank" rel="noreferrer">
              {m.notice.food}
            </a>
            {describe(m.notice) && " (" + describe(m.notice) + ")"}
          </div>
          {entries.length > 1 && <div className="hit__meta">Matched {m.label}</div>}
        </div>
      ))}
      <More label={state.ok && others.length > 0 ? "Recent notices, and what this covers" : "What this covers"}>
        {state.ok && others.length > 0 && (
          <p>
            {matched.size ? "Other notices" : "Notices"} from the last {RECENT_MONTHS} months:{" "}
            {others.map((n, i) => (
              <span key={n.url + n.food}>
                {i > 0 && "; "}
                <a href={n.url} target="_blank" rel="noreferrer">
                  {n.food}
                </a>
                {describe(n) && " (" + describe(n) + ")"}
              </span>
            ))}
          </p>
        )}
        <p>
          A notice covers a whole kind of food, not this exact product, and CDC&apos;s list doesn&apos;t say which outbreaks have ended. Open a notice to
          see.{" "}
          <a href={state.pageUrl || CDC_FALLBACK} target="_blank" rel="noreferrer">
            CDC&apos;s outbreak list
          </a>
        </p>
      </More>
      {!state.ok && (
        <div>
          <button type="button" className="btn btn--ghost" onClick={onCheck}>
            Try again
          </button>
        </div>
      )}
    </div>
  );
}
