import { Fragment, type ReactNode } from "react";
import FlagCard from "@/components/FlagCard";
import FoodName from "@/components/FoodName";
import IngredientList from "@/components/IngredientList";
import Line from "@/components/Line";
import Verdict from "@/components/Verdict";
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

/** One dish of several: a line with its answer where a price would be. A tap opens the reasons. */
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
 * The receipt with an answer on it. One food: the answer, its name, the reasons, what the label lists, then recalls and the
 * fine print. Several dishes: the totals first, then a line for each.
 */
export default function Results({
  mode,
  results,
  profile,
  rules,
  strips,
  save,
  recalled = false,
  example = false,
  said,
  source,
  ingredientsRead = true,
  thumb,
  picture,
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
  /** True when a recall names something like the product on screen. */
  recalled?: boolean;
  /** True for a made-up food someone opened to see how a receipt looks. */
  example?: boolean;
  /** How the read or the lookup went, in a line. Hidden from a screen reader, which has heard it from the page's announced line. */
  said?: string;
  /** Where a looked-up ingredient list came from. */
  source?: ReactNode;
  /** Product mode: false when a photo read came back without an ingredient list. */
  ingredientsRead?: boolean;
  /** The photo the answer is about, printed small beside the food's name. */
  thumb?: ReactNode;
  /** What closes the receipt: the barcode, or the photo of a whole menu. */
  picture?: ReactNode;
  /** A meal photo's own card. When set, it stands in for the list of items. */
  meal?: ReactNode;
  /** Menu mode: what the i-th dish is commonly made with, or the button that asks. */
  made?: (i: number) => ReactNode;
  /** Opens the typing form that this result was read into. */
  onFix?: () => void;
  /** What can be done with the whole list, such as asking Claude about a menu. */
  tools?: ReactNode;
}) {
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
  const fix = onFix && <Line label={mode === "product" ? "Fix the name or ingredients" : "Fix the list"} onClick={onFix} />;

  if (meal) {
    return (
      <section className="results" id="results" aria-label="Answer">
        {results.length === 1 && <Verdict mode={mode} r={results[0]} ingredientsRead={ingredientsRead} recalled={false} />}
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
        <Verdict mode={mode} r={r} ingredientsRead={ingredientsRead} recalled={recalled} />
        {example && <p className="said">This is a made-up food, so you can see how a receipt looks.</p>}
        <FoodName name={r.name || "Unnamed food"} beside={thumb} />
        {mode !== "product" && r.text && <p className="item__text">{r.text}</p>}
        {state === "needs_ingredients" && <p className="item__note">No ingredients on file yet. Add them or photograph the label.</p>}
        {nameFlagsOnly && <p className="item__note">{noListNote(r.flags.map((f) => f.evidence))}</p>}
        {state === "name_only" && <p className="item__note">Only the dish name was checked. Ask what&apos;s in it.</p>}
        {r.flags.map((f) => (
          <FlagCard flag={f} key={f.rule.id} />
        ))}
        <Notes r={r} />
        {save}
        {how}
        {mode === "product" && <IngredientList text={r.text} flags={r.flags} />}
        <Says r={r} />
        {source}
        {fix}
        {tools && <div className="results__tools">{tools}</div>}
        {made?.(0)}
        {strips}
        {basis}
        {picture}
      </section>
    );
  }

  // "No flags" in the totals is only for dishes that were checked beyond their name.
  const n = { avoid: 0, check: 0, none: 0, unchecked: 0 };
  results.forEach((r) => {
    if (resultState(mode, r.name, r.text, r.flags.length) === "name_only") n.unchecked++;
    else n[r.verdict]++;
  });
  return (
    <section className="results" id="results" aria-label="Answer">
      <h1 className="tall">
        <span>{results.length} dishes checked</span>
      </h1>
      {example && <p className="said">This is a made-up menu, so you can see how a receipt looks.</p>}
      <div className="tally">
        <Line label="Avoid" value={n.avoid} tone={n.avoid ? "avoid" : undefined} />
        <Line label="Ask or check first" value={n.check} tone={n.check ? "check" : undefined} />
        <Line label="No flags found" value={n.none} />
        {n.unchecked > 0 && <Line label="Only the name was checked" value={n.unchecked} />}
      </div>
      <p className="verdict__never">No flags never means safe. Tap a dish to see why.</p>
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
      {fix}
      {tools && <div className="results__tools">{tools}</div>}
      {strips}
      {basis}
      {picture}
    </section>
  );
}
