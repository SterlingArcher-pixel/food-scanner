import { AskIcon, AvoidIcon, CheckIcon } from "@/components/Icons";
import { EVIDENCE } from "@/lib/rules/data";
import type { Flag } from "@/lib/rules/types";

const TAB = { avoid: "Avoid", check: "Check", ask: "Ask" } as const;
/** A printed ingredient that only a hospital handout lists: the reader's own team decides, so the card says to ask them. */
const levelWord = (f: Flag) => (f.level === "check" && f.rule.handout ? "Ask your team" : TAB[f.level]);
const ICON = { avoid: <AvoidIcon />, check: <CheckIcon />, ask: <AskIcon /> } as const;

/** One flag: a round marker, the level in words, then what was found and why it matters. */
export default function FlagCard({ flag: f }: { flag: Flag }) {
  return (
    <div className={"flag " + (f.level === "avoid" ? "flag--avoid" : "flag--check") + (f.level === "ask" ? " flag--ask" : "")}>
      <div className="flag__tab" aria-hidden="true">
        {ICON[f.level]}
      </div>
      <div className="flag__body">
        <div className="flag__head">
          <span className="flag__level">{levelWord(f)}</span>
          <span className="conf">{EVIDENCE[f.evidence]}</span>
        </div>
        <div className="flag__title">{f.rule.label}</div>
        {f.matched && (
          <p>
            {f.evidence === "category" ? "Open Food Facts lists it under: " : "Found: "}
            <mark>{f.matched}</mark>
          </p>
        )}
        {f.evidence === "category" && <p>Volunteers file products there, so check the package itself.</p>}
        {f.inferWhy && <p>{f.inferWhy}</p>}
        <p>{f.why}</p>
        {f.labelNote && <p>{f.labelNote}</p>}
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
