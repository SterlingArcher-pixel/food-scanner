import type { ReactNode } from "react";
import FlagCard from "@/components/FlagCard";
import { resultState } from "@/lib/result-state";
import { MEDS } from "@/lib/rules/data";
import type { ItemResult, Mode, Profile, Rule } from "@/lib/rules/types";

const VERDICT = {
  avoid: ["pill--avoid", "Avoid"],
  check: ["pill--check", "Ask or check first"],
  none: ["pill--none", "No flags found"],
} as const;

function ItemCard({ mode, r }: { mode: Mode; r: ItemResult }) {
  const state = resultState(mode, r.name, r.text, r.flags.length);
  const v = VERDICT[r.verdict];
  return (
    <article className="item">
      <div className="item__head">
        <div>
          <div className="item__name">{r.name || "Unnamed item"}</div>
          {r.text && <div className="item__text">{r.text}</div>}
        </div>
        {state !== "needs_ingredients" && <span className={"pill " + v[0]}>{v[1]}</span>}
      </div>
      {state === "needs_ingredients" && (
        <p className="item__note">No ingredients on file yet. Add them or photograph the label.</p>
      )}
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
}: {
  mode: Mode;
  results: ItemResult[];
  profile: Profile;
  rules: Rule[];
  strips?: ReactNode;
}) {
  const n = { avoid: 0, check: 0, none: 0 };
  results.forEach((r) => n[r.verdict]++);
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
          <ItemCard mode={mode} r={r} key={i + r.name} />
        ))}
        {strips}
      </div>
    </section>
  );
}
