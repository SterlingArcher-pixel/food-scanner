"use client";

import { useEffect, useRef } from "react";
import FlagCard from "@/components/FlagCard";
import { RecallDetails } from "@/components/RecallStrip";
import { KITCHEN_GROUPS, kitchenStripKind, nearHits, type KitchenHeadline, type KitchenRow } from "@/lib/kitchen";
import { savedNoListNote } from "@/lib/result-state";
import { cardId } from "@/lib/shelf";
import { fmtDay } from "@/lib/when";

const PILL = {
  avoid: ["pill--avoid", "Avoid"],
  check: ["pill--check", "Ask or check first"],
  none: ["pill--none", "No flags found"],
} as const;
const LEVEL = { avoid: "Avoid", check: "Check", ask: "Ask" } as const;

function KitchenCard({ row, id, onRemove }: { row: KitchenRow; /** Where a tag on the fridge shelf leads. */ id: string; onRemove: (id: string) => void }) {
  const { item, result, recall } = row;
  const results = recall?.status === "ok" ? recall.results : null;
  const near = nearHits(recall).length > 0;
  const anyHit = !!results && results.some((r) => r.status === "ok" && r.hits.length > 0);
  const kept = recall?.status === "ok" ? recall.kept || [] : [];
  // Beside a possible recall, "No flags found" would read as the answer for the whole product. The recall is the answer there.
  const pill = row.group === "unchecked" ? (["pill--none", "No ingredients"] as const) : near && result.verdict === "none" ? null : PILL[result.verdict];
  const saved = fmtDay(item.savedAt);
  return (
    <article className="item" id={id} tabIndex={-1}>
      <div className="item__head">
        <div>
          <div className="item__name">{result.name}</div>
          {saved && <div className="item__text">Saved {saved}</div>}
        </div>
        {pill && <span className={"pill " + pill[0]}>{pill[1]}</span>}
      </div>
      {results && near && (
        <div className="strip strip--match">
          <div className="strip__head">
            <span className="strip__title">Possible recall match</span>
          </div>
          <RecallDetails results={results} />
          {kept.length > 0 && <p className="hint">Couldn&apos;t recheck {kept.join(" or ")} just now. This match is from an earlier check.</p>}
        </div>
      )}
      {recall?.status === "vague" && <p className="item__note">Recalls weren&apos;t checked for this one: its name is too short to match a recall.</p>}
      {result.flags.length > 0 && (
        <>
          <p className="item__label">
            {result.flags.map((f) => (
              <span className="stmt" key={f.rule.id}>
                {(f.level === "check" && f.rule.handout ? "Ask your team" : LEVEL[f.level]) + ": " + f.rule.label}
              </span>
            ))}
          </p>
          {!row.listed && <p className="item__note">{savedNoListNote(result.flags.map((f) => f.evidence))}</p>}
          <details className="related">
            <summary>See why</summary>
            <div className="kwhy">
              {result.flags.map((f) => (
                <FlagCard flag={f} key={f.rule.id} />
              ))}
            </div>
          </details>
        </>
      )}
      {!row.listed && result.flags.length === 0 && <p className="item__note">No ingredients on file. Scan it again and photograph the ingredient list to check it.</p>}
      {result.notes.map((n) => (
        <p className="item__note" key={n}>
          {n}
        </p>
      ))}
      {/* Recalls that only share a brand or a food word. They sit last: they are the least likely to be about this product. */}
      {results && !near && anyHit && <RecallDetails results={results} />}
      <div>
        <button type="button" className="linkbtn krem" aria-label={`Remove ${result.name} from my kitchen`} onClick={() => onRemove(item.id)}>
          Remove
        </button>
      </div>
    </article>
  );
}

/**
 * The saved list: one line about recalls, then the items in groups, a possible recall match first.
 * Never says safe or not recalled.
 */
export default function KitchenList({
  rows,
  headline,
  busy,
  removed,
  onRemove,
  onRetry,
  onUndo,
}: {
  rows: KitchenRow[];
  headline: KitchenHeadline;
  /** True while the recall lists are being read. */
  busy: boolean;
  /** The name of the item just taken off, while it can still be put back. */
  removed?: string;
  onRemove: (id: string) => void;
  /** Reads the recall lists again. Offered only when one couldn't be read. */
  onRetry: () => void;
  onUndo: () => void;
}) {
  // After a removal the button that was pressed is gone. Focus goes to Undo, which is on screen, so the page doesn't jump.
  const undo = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (removed) undo.current?.focus({ preventScroll: true });
  }, [removed]);

  return (
    <div className="kitchen" id="kitchen-list" tabIndex={-1}>
      {rows.length === 0 ? (
        <p className="empty">Nothing saved yet. Check a packaged food, then tap Save to my kitchen.</p>
      ) : (
        <>
          <div className={"strip strip--" + kitchenStripKind(headline.kind)}>
            <div className="strip__head">
              <span className="strip__title">Recalls</span>
            </div>
            <p className="strip__headline" role="status">
              {headline.text}
            </p>
            {/* The lists are read at most once an hour, so a button is only offered when one couldn't be read. */}
            {headline.incomplete && !busy && (
              <div>
                <button type="button" className="btn btn--ghost" onClick={onRetry}>
                  Try again
                </button>
              </div>
            )}
          </div>
          {KITCHEN_GROUPS.map((g) => {
            const mine = rows.filter((r) => r.group === g.id);
            if (!mine.length) return null;
            return (
              <section className="kgroup" key={g.id} aria-labelledby={"kg-" + g.id}>
                <h2 id={"kg-" + g.id}>{g.title}</h2>
                {mine.map((row) => (
                  <KitchenCard row={row} id={cardId(rows.indexOf(row))} onRemove={onRemove} key={row.item.id} />
                ))}
              </section>
            );
          })}
        </>
      )}
      {/* Always on the page, so a screen reader announces a removal. Empty means hidden. It stays at the foot of the screen. */}
      <p className="status kundo" role="status">
        {removed && (
          <>
            Removed {removed}.{" "}
            <button type="button" className="linkbtn" ref={undo} onClick={onUndo}>
              Undo
            </button>
          </>
        )}
      </p>
    </div>
  );
}
