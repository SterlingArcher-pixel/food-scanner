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
  entries: { label: string; name: string; text: string; served?: boolean }[];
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
  // One line for each notice, however many things here it names.
  const matches = new Map<string, { notice: Notice; labels: string[] }>();
  for (const e of entries) {
    for (const n of matchNotices(state.notices, e.name, e.text, e.served)) {
      const hit = matches.get(n.url + n.food);
      if (!hit) matches.set(n.url + n.food, { notice: n, labels: [e.label] });
      else if (!hit.labels.includes(e.label)) hit.labels.push(e.label);
    }
  }
  const kind = !state.ok ? "error" : matches.size ? "match" : "none";
  const others = state.notices.filter((n) => !matches.has(n.url + n.food));
  return (
    <div className={"strip strip--" + kind}>
      {title}
      <p className="strip__headline" role="status">
        {outbreakHeadline(state.ok ? "ok" : "error", state.notices.length, matches.size, time, nameOnly)}
      </p>
      {[...matches].map(([key, m]) => (
        <div className="hit" key={key}>
          <div>
            <a href={m.notice.url} target="_blank" rel="noreferrer">
              {m.notice.food}
            </a>
            {describe(m.notice) && " (" + describe(m.notice) + ")"}
          </div>
          {entries.length > 1 && <div className="hit__meta">Matched {m.labels.join(", ")}</div>}
        </div>
      ))}
      <More label={state.ok && others.length > 0 ? "Recent notices, and what this covers" : "What this covers"}>
        {state.ok && others.length > 0 && (
          <p>
            {matches.size ? "Other notices" : "Notices"} from the last {RECENT_MONTHS} months:{" "}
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
