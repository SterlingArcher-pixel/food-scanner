"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import DishFoods from "@/components/DishFoods";
import FlagCard from "@/components/FlagCard";
import PlateFoods from "@/components/PlateFoods";
import type { MealAction, MealState } from "@/lib/meal";
import type { RecipeAnswer } from "@/lib/recipe-lookup";
import type { Flag, ItemResult, Rule, UsualFood } from "@/lib/rules/types";

const VERDICT = {
  avoid: ["pill--avoid", "Avoid"],
  check: ["pill--check", "Ask or check first"],
} as const;

/** Flags the photo itself raised, and flags the dish's name raised. */
const fromPhoto = (f: Flag) => f.evidence === "seen" || f.evidence === "unsure";

function Cards({ title, flags }: { title: string; flags: Flag[] }) {
  if (!flags.length) return null;
  return (
    <section className="meal__part">
      <h4 className="meal__h">{title}</h4>
      {flags.map((f) => (
        <FlagCard flag={f} askLabel="Ask before you eat: " key={f.rule.id} />
      ))}
    </section>
  );
}

/**
 * A photo of a plate of food. The dish is confirmed first, because its name raises things a photo can't show.
 * The result never reads as clear: it ends with what no photo can show.
 */
export default function MealCard({
  meal,
  result,
  blind,
  rules = [],
  usual = [],
  recipe = null,
  more,
  second,
  onAction,
}: {
  meal: MealState;
  /** Null until the dish is confirmed. */
  result: ItemResult | null;
  /** What a photo can't show for this person and this meal. */
  blind: string[];
  /** The rules that are on for this person, to mark a listed food one of them is about. */
  rules?: Rule[];
  /** What the confirmed dish is commonly made with, from USDA and Claude. */
  usual?: UsualFood[];
  recipe?: RecipeAnswer | null;
  /** A button that asks what a renamed dish is made with. */
  more?: ReactNode;
  /** The button that adds a second photo of the same plate. */
  second?: ReactNode;
  onAction: (a: MealAction) => void;
}) {
  // A tap on Yes or Change swaps what's on screen. Focus follows it, so a keyboard or screen reader isn't left on a button that is gone.
  const head = useRef<HTMLHeadingElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const last = useRef(meal.step);
  // Typed in the "or name it" box and not added yet. The main button adds it, so it can't be left behind.
  const [draft, setDraft] = useState("");
  const plate = <PlateFoods meal={meal} draft={draft} onDraft={setDraft} onAction={onAction} second={second} />;
  useEffect(() => {
    if (last.current === meal.step) return;
    last.current = meal.step;
    (meal.step === "type" ? box.current : head.current)?.focus();
  }, [meal.step]);

  if (meal.step === "ask") {
    return (
      <article className="item meal">
        <h3 className="item__name">This looks like: {meal.read}</h3>
        <p>Is that right? The name matters, because it can raise things a photo can&apos;t show.</p>
        {plate}
        <div className="meal__actions">
          <button type="button" className="btn" onClick={() => {
              onAction({ type: "yes", also: draft });
              setDraft("");
            }}>
            Yes, check it
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => onAction({ type: "type" })}>
            No, type the name
          </button>
        </div>
      </article>
    );
  }

  if (meal.step === "type" || !result) {
    return (
      <article className="item meal">
        <h3 className="item__name">What is this dish?</h3>
        <p>
          {meal.read
            ? "The photo reader's best guess is in the box. Change it if it's wrong."
            : "The photo reader couldn't tell what this is. Type its name to check it."}
        </p>
        <form
          className="meal__form"
          id="meal-form"
          onSubmit={(e) => {
            e.preventDefault();
            onAction({ type: "check", also: draft });
            setDraft("");
          }}
        >
          <label className="field" htmlFor="meal-name">
            Dish name <span className="hint">Add anything the menu or your server said about how it&apos;s made</span>
          </label>
          <input ref={box} type="text" id="meal-name" autoComplete="off" value={meal.line} onChange={(e) => onAction({ type: "line", text: e.target.value })} />
        </form>
        {plate}
        <div>
          <button type="submit" form="meal-form" className="btn" disabled={!meal.line.trim()}>
            Check this dish
          </button>
        </div>
      </article>
    );
  }

  const seen = result.flags.filter(fromPhoto);
  const named = result.flags.filter((f) => !fromPhoto(f));
  const v = result.verdict === "none" ? null : VERDICT[result.verdict];
  return (
    <article className="item meal">
      <div className="item__head">
        <div>
          <h3 className="item__name" tabIndex={-1} ref={head}>
            {result.name}
          </h3>
          {result.text && <div className="item__text">{result.text}</div>}
        </div>
        {v && <span className={"pill " + v[0]}>{v[1]}</span>}
      </div>
      <div>
        <button type="button" className="meal__change" onClick={() => onAction({ type: "change" })}>
          {meal.foods.length || meal.added.length ? "Change the dish or its foods" : "Change the dish name"}
        </button>
      </div>
      <Cards title="Seen on the plate" flags={seen} />
      <Cards title={meal.added.length ? "From the dish name and what you added" : "From the dish name"} flags={named} />
      {result.flags.length === 0 && (
        <p className="item__note">
          Nothing on the list was visible in the photo or named in the dish. That is not a clear result, because of what a photo can&apos;t show.
        </p>
      )}
      <DishFoods heading="h4" usual={usual} recipe={recipe} rules={rules} plate={meal.foods} added={meal.added} />
      {more}
      {blind.length > 0 && (
        <section className="meal__part blind">
          <h4 className="meal__h">A photo can&apos;t show</h4>
          <ul>
            {blind.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
          <p>Ask about these before you eat.</p>
        </section>
      )}
    </article>
  );
}
