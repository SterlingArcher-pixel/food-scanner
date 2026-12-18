import { EVIDENCE } from "@/lib/rules/data";
import type { Flag } from "@/lib/rules/types";

const TAB = { avoid: "Avoid", check: "Check", ask: "Ask" } as const;

/** One flag, drawn like a pharmacy warning sticker. */
export default function FlagCard({ flag: f }: { flag: Flag }) {
  return (
    <div className={"flag " + (f.level === "avoid" ? "flag--avoid" : "flag--check")}>
      <div className="flag__tab">{TAB[f.level]}</div>
      <div className="flag__body">
        <div className="flag__head">
          <span className="flag__title">{f.rule.label}</span>
          <span className="conf">{EVIDENCE[f.evidence]}</span>
        </div>
        {f.matched && (
          <p>
            Found: <mark>{f.matched}</mark>
          </p>
        )}
        {f.inferWhy && <p>{f.inferWhy}</p>}
        <p>{f.why}</p>
        {f.labelNote && <p>{f.labelNote}</p>}
        {f.extra && <p>{f.extra}</p>}
        {f.safer && (
          <p>
            <b>Safer choice: </b>
            {f.safer}
          </p>
        )}
        {f.swapNote && (
          <p>
            <b>Before you swap: </b>
            {f.swapNote}
          </p>
        )}
        {f.ask && (
          <p>
            <b>Ask your server: </b>
            {f.ask}
          </p>
        )}
        <p className="flag__src">
          Source:{" "}
          {f.sources.map((s, i) => (
            <span key={s.short}>
              {i > 0 && ", "}
              {s.url ? (
                <a href={s.url} target="_blank" rel="noreferrer">
                  {s.short}
                </a>
              ) : (
                s.short
              )}
            </span>
          ))}
        </p>
      </div>
    </div>
  );
}
