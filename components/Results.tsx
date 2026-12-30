import { Fragment, type ReactNode } from "react";
import FlagCard from "@/components/FlagCard";
import { FoodCard } from "@/components/FoodName";
import IngredientList from "@/components/IngredientList";
import Row, { Fact } from "@/components/Row";
import AnswerHead from "@/components/Verdict";
import { menuCount } from "@/lib/menu-answer";
import { ingredientsChecked, noListNote, resultState } from "@/lib/result-state";
import { checkedFor } from "@/lib/profile-label";
import { coverage } from "@/lib/rules/engine";
import type { ItemResult, Mode, Profile, Rule } from "@/lib/rules/types";

const VERDICT = {
  avoid: ["pill--avoid", "Avoid"],
  check: ["pill--check", "Ask or check"],
  none: ["pill--none", "No flags"],
} as const;

const Notes = ({ r }: { r: ItemResult }) =>
  r.notes.map((n) => (
    <p className="item__note" key={n}>
      {n}
    </p>
  ));

const Says = ({ r }: { r: ItemResult }) =>
  r.statements.length > 0 && (
    <p className="item__label">
      <span className="hint">Label says:</span>
      {r.statements.map((s) => (
        <span className="stmt" key={s}>
          {s}
        </span>
      ))}
    </p>
  );

/** One dish of several: a line with its answer at the right. A tap opens the reasons. */
function DishLine({ r, made }: { r: ItemResult; made?: ReactNode }) {
  const state = resultState("menu", r.name, r.text, r.flags.length);
  const [cls, word] = state === "name_only" ? ["pill--none", "Name only"] : VERDICT[r.verdict];
  return (
    <details className="fold">
      <summary>
        <span className="fold__name">
          {r.name || "Unnamed item"}
          {r.flags.length > 0 && <small>{r.flags.map((f) => f.rule.label).join(", ")}</small>}
        </span>
        <span className={"pill " + cls}>{word}</span>
      </summary>
      <div className="fold__in">
        {r.text && <p className="item__text">{r.text}</p>}
        {state === "name_only" && <p className="item__note">Only the dish name was checked. Ask what&apos;s in it.</p>}
        {r.flags.map((f) => (
          <FlagCard flag={f} key={f.rule.id} />
        ))}
        <Notes r={r} />
        {made}
      </div>
    </details>
  );
}

/**
 * An answer, from its card down. One food: the answer and its name, the reasons, then what the label lists, recalls and the fine
 * print, each a tap away. Several dishes: the worst answer and the count, then a line for each.
 */
export default function Results({
  mode,
  results,
  profile,
  rules,
  strips,
  save,
  recalled = false,
  from,
  said,
  source,
  ingredientsRead = true,
  thumb,
  meal,
  made,
  onFix,
  tools,
}: {
  mode: Mode;
  results: ItemResult[];
  profile: Profile;
  rules: Rule[];
  strips?: ReactNode;
  /** The control that keeps the product on screen in saved foods. */
  save?: ReactNode;
  /** True when a recall names something like the product on screen. The recall's details then come before the flags. */
  recalled?: boolean;
  /** Where the food came from, in a few words: a photo, a barcode's number, or that it is made up. */
  from?: string;
  /** How the read or the lookup went, in a line. Hidden from a screen reader, which has heard it from the page's announced line. */
  said?: string;
  /** Where a looked-up ingredient list came from. */
  source?: ReactNode;
  /** Product mode: false when a photo read came back without an ingredient list. */
  ingredientsRead?: boolean;
  /** The photo the answer is about, small. */
  thumb?: ReactNode;
  /** A meal photo's own card. When set, it stands in for the list of items. */
  meal?: ReactNode;
  /** Menu mode: what the i-th dish is commonly made with, or the button that asks. */
  made?: (i: number) => ReactNode;
  /** Opens the typing form that this result was read into. */
  onFix?: () => void;
  /** What can be done with the whole list, such as asking Claude about a menu. */
  tools?: ReactNode;
}) {
  const answer = <AnswerHead mode={mode} results={results} ingredientsRead={ingredientsRead} recalled={recalled} />;
  const basis = (
    <p className="hint" id="basis">
      {checkedFor(profile, coverage(rules, profile.meds))}
    </p>
  );
  const how = said && (
    <p className="said" aria-hidden="true">
      {said}
    </p>
  );
  const fix = onFix && <Row label={mode === "product" ? "Fix the name or ingredients" : "Fix the list"} onClick={onFix} />;

  if (meal) {
    return (
      <section className="results" id="results" aria-label="Answer">
        {meal}
        {strips}
        {basis}
      </section>
    );
  }

  if (results.length === 1) {
    const r = results[0];
    const state = resultState(mode, r.name, r.text, r.flags.length, ingredientsRead);
    // A product's flags can come from its name alone. Say so, or the list of flags reads as the whole answer.
    const nameFlagsOnly = mode === "product" && state === "flags" && !ingredientsChecked(r.text, ingredientsRead);
    return (
      <section className="results" id="results" aria-label="Answer">
        <FoodCard answer={answer} name={r.name || "Unnamed food"} from={from} photo={thumb} />
        {mode !== "product" && r.text && <p className="item__text">{r.text}</p>}
        {state === "needs_ingredients" && <p className="lead">{said || "No ingredients on file yet. Add them or photograph the label."}</p>}
        {nameFlagsOnly && <p className="item__note">{noListNote(r.flags.map((f) => f.evidence))}</p>}
        {state === "name_only" && <p className="item__note">Only the dish name was checked. Ask what&apos;s in it.</p>}
        {recalled && strips}
        {r.flags.map((f) => (
          <FlagCard flag={f} key={f.rule.id} />
        ))}
        <Notes r={r} />
        {state !== "needs_ingredients" && how}
        <div className="rows">
          {mode === "product" && <IngredientList text={r.text} flags={r.flags} open={r.flags.length === 0} />}
          {fix}
        </div>
        <Says r={r} />
        {source}
        {save}
        {tools && <div className="results__tools">{tools}</div>}
        {made?.(0)}
        {!recalled && strips}
        {basis}
      </section>
    );
  }

  const n = menuCount(results);
  return (
    <section className="results" id="results" aria-label="Answer">
      <div className="card">
        {answer}
        <div className="food food--count">
          {thumb}
          <div className="food__text">
            <h2 className="name">{results.length} dishes checked</h2>
            {from && <p className="hint">{from}</p>}
            <div className="facts">
              <Fact label="Avoid" value={n.avoid} tone={n.avoid ? "avoid" : undefined} />
              <Fact label="Ask or check first" value={n.check} tone={n.check ? "check" : undefined} />
              <Fact label="No flags found" value={n.none} />
              {n.unchecked > 0 && <Fact label="Only the name was checked" value={n.unchecked} />}
            </div>
          </div>
        </div>
      </div>
      {/* A gray answer has already said it. */}
      {(n.avoid > 0 || n.check > 0) && <p className="verdict__never">No flags never means safe. Tap a dish to see why.</p>}
      {how}
      <div className="folds" id="items">
        {results.map((r, i) => {
          // A menu's heading shows once, above the dishes read under it, so it is plain which heading each dish was given.
          const section = r.section || "";
          const before = i > 0 ? results[i - 1].section || "" : "";
          return (
            <Fragment key={i + r.name}>
              {section !== before &&
                (section ? (
                  <h2 className="menu-section">{section}</h2>
                ) : (
                  // No heading after a headed group: a rule, so the dish doesn't read as part of the group above.
                  <hr className="menu-break" />
                ))}
              <DishLine r={r} made={made?.(i)} />
            </Fragment>
          );
        })}
      </div>
      {fix && <div className="rows">{fix}</div>}
      {tools && <div className="results__tools">{tools}</div>}
      {strips}
      {basis}
    </section>
  );
}
