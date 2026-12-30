import { Fragment, type ReactNode } from "react";
import FlagCard from "@/components/FlagCard";
import Verdict from "@/components/Verdict";
import { ingredientsChecked, noListNote, resultState } from "@/lib/result-state";
import { checkedFor } from "@/lib/profile-label";
import { coverage } from "@/lib/rules/engine";
import type { ItemResult, Mode, Profile, Rule } from "@/lib/rules/types";

const VERDICT = {
  avoid: ["pill--avoid", "Avoid"],
  check: ["pill--check", "Ask or check first"],
  none: ["pill--none", "No flags found"],
} as const;

function ItemCard({ mode, r, ingredientsRead, alone, tools, onPhoto, made }: { mode: Mode; r: ItemResult; ingredientsRead: boolean; /** The only item, so its answer is the banner above it. */ alone: boolean; /** Goes under the only item's name. */ tools?: ReactNode; onPhoto?: () => void; made?: ReactNode }) {
  const state = resultState(mode, r.name, r.text, r.flags.length, ingredientsRead);
  const v = VERDICT[r.verdict];
  // A product's flags can come from its name alone. Say so, or the list of flags reads as the whole answer.
  const nameFlagsOnly = mode === "product" && state === "flags" && !ingredientsChecked(r.text, ingredientsRead);
  return (
    <article className="item">
      <div className="item__head">
        <div>
          <div className="item__name">{r.name || "Unnamed item"}</div>
          {r.text && <div className="item__text">{r.text}</div>}
        </div>
        {!alone && (state === "flags" || state === "no_flags") && <span className={"pill " + v[0]}>{v[1]}</span>}
        {!alone && state === "name_only" && <span className="pill pill--none">Name only</span>}
      </div>
      {tools}
      {state === "needs_ingredients" && (
        <p className="item__note">No ingredients on file yet. Add them or photograph the label.</p>
      )}
      {nameFlagsOnly && (
        <p className="item__note">{noListNote(r.flags.map((f) => f.evidence))}</p>
      )}
      {(state === "needs_ingredients" || nameFlagsOnly) && onPhoto && (
        <div>
          <button type="button" className="btn" onClick={onPhoto}>
            Photograph the ingredient list
          </button>
        </div>
      )}
      {state === "name_only" && <p className="item__note">Only the dish name was checked. Ask what&apos;s in it.</p>}
      {r.statements.length > 0 && (
        <p className="item__label">
          <span className="hint">Label says:</span>
          {r.statements.map((s) => (
            <span className="stmt" key={s}>
              {s}
            </span>
          ))}
        </p>
      )}
      {r.flags.map((f) => (
        <FlagCard flag={f} key={f.rule.id} />
      ))}
      {r.notes.map((n) => (
        <p className="item__note" key={n}>
          {n}
        </p>
      ))}
      {made}
    </article>
  );
}

export default function Results({
  mode,
  results,
  profile,
  rules,
  strips,
  save,
  recalled = false,
  old = false,
  said,
  ingredientsRead = true,
  onPhoto,
  meal,
  made,
  moved,
  onFix,
  tools,
}: {
  mode: Mode;
  results: ItemResult[];
  profile: Profile;
  rules: Rule[];
  strips?: ReactNode;
  /** The control that keeps the product on screen in My kitchen. Shown under the product's result. */
  save?: ReactNode;
  /** True when a recall names something like the product on screen. */
  recalled?: boolean;
  /** True when a newer read has failed, so this answer is for the food before it. */
  old?: boolean;
  /** How the read or the lookup went, in a line. Hidden from a screen reader, which has heard it from the page's announced line. */
  said?: string;
  /** Product mode: false when a photo read came back without an ingredient list. */
  ingredientsRead?: boolean;
  /** Opens the photo picker. Offered on a product whose ingredient list is missing, when photo reading is on. */
  onPhoto?: () => void;
  /** A meal photo's own card. When set, it stands in for the list of items. */
  meal?: ReactNode;
  /** Menu mode: what the i-th dish is commonly made with, or the button that asks. */
  made?: (i: number) => ReactNode;
  /** Why the open tab changed, when a photo turned out to be the other tab's kind of food. */
  moved?: string;
  /** Opens the typing form that this result was read into. */
  onFix?: () => void;
  /** What can be done with the whole list, such as asking Claude about a menu. */
  tools?: ReactNode;
}) {
  // "No flags" in the tally is only for items that were checked beyond their name.
  const n = { avoid: 0, check: 0, none: 0, unchecked: 0 };
  results.forEach((r) => {
    const state = resultState(mode, r.name, r.text, r.flags.length, ingredientsRead);
    if (state === "name_only" || state === "needs_ingredients") n.unchecked++;
    else n[r.verdict]++;
  });
  // One food gets a banner, and then its own name. A plate starts with its own question. What was checked for goes last on both.
  const one = !!meal || results.length === 1;
  const basis = (
    <p className="hint" id="basis">
      {checkedFor(profile, coverage(rules, profile.meds))}
    </p>
  );
  const actions = !meal && (onFix || tools) && (
    <div className="results__tools">
      {onFix && (
        <button type="button" className="meal__change" onClick={onFix}>
          {mode === "product" ? "Fix the name or ingredients" : "Fix the list"}
        </button>
      )}
      {tools}
    </div>
  );

  return (
    <section className="results" id="results" aria-labelledby="h-results">
      {old && <p className="results__old">This is your last answer.</p>}
      {results.length === 1 && <Verdict mode={mode} r={results[0]} ingredientsRead={ingredientsRead} recalled={recalled} />}
      <h2 id="h-results" className={one ? "sr" : undefined}>
        Results
      </h2>
      {results.length > 1 && (
        <div className="tally" role="status">
          <span className="pill pill--avoid">{n.avoid} avoid</span>
          <span className="pill pill--check">{n.check} ask or check</span>
          <span className="pill pill--none">{n.none} no flags</span>
          {n.unchecked > 0 && <span className="pill pill--none">{n.unchecked} name only</span>}
        </div>
      )}
      {moved && <p className="status">{moved}</p>}
      {said && (
        <p className="status" aria-hidden="true">
          {said}
        </p>
      )}
      {!one && basis}
      {!one && actions}
      <div className="items" id="items">
        {meal}
        {!meal &&
          results.map((r, i) => {
            // A menu's heading shows once, above the dishes read under it, so it is plain which heading each dish was given.
            const section = r.section || "";
            const before = i > 0 ? results[i - 1].section || "" : "";
            return (
              <Fragment key={i + r.name}>
                {section !== before &&
                  (section ? (
                    <h3 className="menu-section">{section}</h3>
                  ) : (
                    // No heading after a headed group: a rule, so the dish doesn't read as part of the group above.
                    <hr className="menu-break" />
                  ))}
                <ItemCard mode={mode} r={r} ingredientsRead={ingredientsRead} alone={one} tools={one && actions} onPhoto={mode === "product" ? onPhoto : undefined} made={made?.(i)} />
              </Fragment>
            );
          })}
        {!meal && results.length > 0 && save}
        {strips}
      </div>
      {one && basis}
    </section>
  );
}
