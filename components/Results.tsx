import type { ReactNode } from "react";
import FlagCard from "@/components/FlagCard";
import { ingredientsChecked, resultState } from "@/lib/result-state";
import { MEDS } from "@/lib/rules/data";
import type { ItemResult, Mode, Profile, Rule } from "@/lib/rules/types";

const VERDICT = {
  avoid: ["pill--avoid", "Avoid"],
  check: ["pill--check", "Ask or check first"],
  none: ["pill--none", "No flags found"],
} as const;

function ItemCard({ mode, r, ingredientsRead, onPhoto }: { mode: Mode; r: ItemResult; ingredientsRead: boolean; onPhoto?: () => void }) {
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
        {(state === "flags" || state === "no_flags") && <span className={"pill " + v[0]}>{v[1]}</span>}
        {state === "name_only" && <span className="pill pill--none">Name only</span>}
      </div>
      {state === "needs_ingredients" && (
        <p className="item__note">No ingredients on file yet. Add them or photograph the label.</p>
      )}
      {nameFlagsOnly && (
        <p className="item__note">These flags come from the name alone. No ingredient list was checked. Add it or photograph the label.</p>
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
    </article>
  );
}

export default function Results({
  mode,
  results,
  profile,
  rules,
  strips,
  ingredientsRead = true,
  onPhoto,
}: {
  mode: Mode;
  results: ItemResult[];
  profile: Profile;
  rules: Rule[];
  strips?: ReactNode;
  /** Product mode: false when a photo read came back without an ingredient list. */
  ingredientsRead?: boolean;
  /** Opens the photo picker. Offered on a product whose ingredient list is missing, when photo reading is on. */
  onPhoto?: () => void;
}) {
  // "No flags" in the tally is only for items that were checked beyond their name.
  const n = { avoid: 0, check: 0, none: 0, unchecked: 0 };
  results.forEach((r) => {
    const state = resultState(mode, r.name, r.text, r.flags.length, ingredientsRead);
    if (state === "name_only" || state === "needs_ingredients") n.unchecked++;
    else n[r.verdict]++;
  });
  const drug = rules.filter((r) => r.kind === "drug").length;
  const food = rules.filter((r) => r.kind === "food").length;
  const team = rules.filter((r) => r.kind === "team").length;
  const meds = MEDS.filter((m) => profile.meds.includes(m.id)).map((m) => m.name);
  const basis =
    (meds.length
      ? `Checked for ${meds.join(", ")}: ${drug} medication and supplement rules, `
      : "No medication selected, so medication rules are off. Checked against ") +
    `${food} food-safety rules and ${team} ${team === 1 ? "item" : "items"} from your care team's list.`;

  return (
    <section className="results" aria-labelledby="h-results">
      <div className="results__head">
        <h2 id="h-results">Results</h2>
        {results.length > 1 && (
          <div className="tally" role="status">
            <span className="pill pill--avoid">{n.avoid} avoid</span>
            <span className="pill pill--check">{n.check} ask or check</span>
            <span className="pill pill--none">{n.none} no flags</span>
            {n.unchecked > 0 && <span className="pill pill--none">{n.unchecked} name only</span>}
          </div>
        )}
      </div>
      <p className="hint" id="basis">
        {basis}
      </p>
      <div className="items" id="items">
        {results.length === 0 && (
          <p className="empty">
            {mode === "product"
              ? "Scan a barcode, photograph a label, or type the ingredients to check a product."
              : "Type or photograph a menu to check it."}
          </p>
        )}
        {results.map((r, i) => (
          <ItemCard mode={mode} r={r} ingredientsRead={ingredientsRead} onPhoto={mode === "product" ? onPhoto : undefined} key={i + r.name} />
        ))}
        {strips}
      </div>
    </section>
  );
}
