import Link from "next/link";
import { AskIcon, AvoidIcon, CheckIcon } from "@/components/Icons";
import { EVIDENCE } from "@/lib/rules/data";
import type { Flag } from "@/lib/rules/types";

const TAB = { avoid: "Avoid", check: "Check", ask: "Ask" } as const;
/** A printed ingredient that only a hospital handout or a study names: the reader's own team decides, so the card says to ask them. */
const levelWord = (f: Flag) => (f.level === "check" && f.rule.handout ? "Ask your team" : TAB[f.level]);
const ICON = { avoid: <AvoidIcon />, check: <CheckIcon />, ask: <AskIcon /> } as const;

/** The food itself was seen plainly. What the photo leaves open is how it was made, and the card's own reason says so. */
const unseenMakings = (f: Flag) => f.evidence === "unsure" && f.rule.id === "raw_egg" && f.inferWhy !== "";

/** How a card introduces the words it matched. A photo sighting says so, and an unsure one says it only could be. */
const found = (f: Flag) =>
  f.evidence === "category" ? "Open Food Facts lists it under: " : f.evidence === "seen" || unseenMakings(f) ? "Seen: " : f.evidence === "unsure" ? "Could be: " : "Found: ";

/** A card names its strongest sources. The rest are on the rules page, so a card stays short. */
const SHOWN_SOURCES = 3;

/**
 * One flag. In view: the level in words, the food, and the one thing that matters most, which is the question to ask when
 * there is one and the reason when there isn't. A tap opens the rest: how sure it is, what the source suggests, and the sources.
 */
export default function FlagCard({
  flag: f,
  askLabel = "Ask your server: ",
}: {
  flag: Flag;
  /** Who the question is for. A plate already served may not have a server to ask. */
  askLabel?: string;
}) {
  const asks = f.level === "ask" && !!f.ask;
  return (
    <section className={"flag " + (f.level === "avoid" ? "flag--avoid" : "flag--check") + (f.level === "ask" ? " flag--ask" : "")}>
      <div className="flag__head">
        <div className="flag__tab" aria-hidden="true">
          {ICON[f.level]}
        </div>
        <div>
          <span className="flag__level">{levelWord(f)}</span>
          <div className="flag__title">{f.rule.label}</div>
        </div>
      </div>
      {f.matched && (
        <p className="flag__found">
          {found(f)}
          <mark>{f.matched}</mark>
        </p>
      )}
      {asks ? (
        <p className="flag__ask">
          <b>{askLabel}</b>
          {f.ask}
        </p>
      ) : (
        <p>{f.why}</p>
      )}
      <details className="more">
        <summary>{asks ? "Why, and the source" : "More, and the source"}</summary>
        <div className="more__in">
          <p>
            <span className="conf">{EVIDENCE[f.evidence]}</span>
          </p>
          {f.evidence === "category" && <p>Volunteers file products there, so check the package itself.</p>}
          {f.evidence === "seen" && <p>Claude read this from the photo. Check it against your plate.</p>}
          {f.evidence === "unsure" && !unseenMakings(f) && (
            <p>{f.rule.id === "raw_meat" ? "Color can't show whether it got hot enough inside. A food thermometer can." : "The photo isn't clear enough to tell which."}</p>
          )}
          {f.inferWhy && <p>{f.inferWhy}</p>}
          {asks && <p>{f.why}</p>}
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
          {f.ask && !asks && (
            <p>
              <b>{askLabel}</b>
              {f.ask}
            </p>
          )}
          <p className="flag__src">
            Source:{" "}
            {f.sources.slice(0, SHOWN_SOURCES).map((s, i) => (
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
            {f.sources.length > SHOWN_SOURCES && (
              <>
                , and <Link href="/rules">{f.sources.length - SHOWN_SOURCES} more</Link>
              </>
            )}
          </p>
        </div>
      </details>
    </section>
  );
}
