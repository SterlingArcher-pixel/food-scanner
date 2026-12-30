"use client";

import { useState, type ReactNode } from "react";
import DishFoods from "@/components/DishFoods";
import FlagCard from "@/components/FlagCard";
import FoodName, { FoodCard } from "@/components/FoodName";
import PlateFoods from "@/components/PlateFoods";
import Row from "@/components/Row";
import AnswerHead from "@/components/Verdict";
import type { MealAction, MealState } from "@/lib/meal";
import type { RecipeAnswer } from "@/lib/recipe-lookup";
import type { Flag, ItemResult, Rule, UsualFood } from "@/lib/rules/types";

/** The form that the main button at the foot of the screen sends while a plate is being confirmed. */
export const MEAL_FORM = "meal-form";

/** Flags the photo itself raised, and flags the dish's name raised. */
const fromPhoto = (f: Flag) => f.evidence === "seen" || f.evidence === "unsure";

function Cards({ title, flags }: { title: string; flags: Flag[] }) {
  if (!flags.length) return null;
  return (
    <section className="meal__part">
      <h3 className="part__h">{title}</h3>
      {flags.map((f) => (
        <FlagCard flag={f} askLabel="Ask before you eat: " key={f.rule.id} />
      ))}
    </section>
  );
}

/** The question in the band while a plate is being confirmed. */
export function MealHead({ meal }: { meal: MealState }) {
  return meal.step === "ask" ? <FoodName as="h1" before="This looks like" name={meal.read} /> : <h1>What is this dish?</h1>;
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
  picture,
  thumb,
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
  /** The photo, large, while the dish is being confirmed. */
  picture?: ReactNode;
  /** The same photo, small, beside the name on the answer. */
  thumb?: ReactNode;
  onAction: (a: MealAction) => void;
}) {
  // Typed in the "or name it" box and not added yet. The main button adds it, so it can't be left behind.
  const [draft, setDraft] = useState("");
  const plate = <PlateFoods meal={meal} draft={draft} onDraft={setDraft} onAction={onAction} second={second} />;

  if (meal.step === "ask") {
    return (
      <article className="item meal">
        {picture}
        <p className="lead">Is that right? The name matters, because it can bring up things a photo can&apos;t show.</p>
        {/* Yes and No are at the foot of the screen. Yes sends this. Anything still in the "Or name it" box goes with it. */}
        <form
          id={MEAL_FORM}
          onSubmit={(e) => {
            e.preventDefault();
            onAction({ type: "yes", also: draft });
            setDraft("");
          }}
        />
        {plate}
      </article>
    );
  }

  if (meal.step === "type" || !result) {
    return (
      <article className="item meal">
        <p className="lead">
          {meal.read
            ? "The photo reader's best guess is in the box. Change it if it's wrong."
            : "The photo reader couldn't tell what this is. Type its name to check it."}
        </p>
        <form
          className="meal__form"
          id={MEAL_FORM}
          onSubmit={(e) => {
            e.preventDefault();
            onAction({ type: "check", also: draft });
            setDraft("");
          }}
        >
          <label className="field" htmlFor="meal-name">
            Dish name <span className="hint">Add anything the menu or your server said about how it&apos;s made</span>
          </label>
          <input data-first type="text" id="meal-name" autoComplete="off" value={meal.line} onChange={(e) => onAction({ type: "line", text: e.target.value })} />
        </form>
        {picture}
        {plate}
      </article>
    );
  }

  const seen = result.flags.filter(fromPhoto);
  const named = result.flags.filter((f) => !fromPhoto(f));
  return (
    <article className="item meal">
      <FoodCard answer={<AnswerHead mode="meal" results={[result]} />} name={result.name} from="From your photo" photo={thumb} />
      {result.text && <div className="item__text">{result.text}</div>}
      <Cards title="Seen on the plate" flags={seen} />
      <Cards title={meal.added.length ? "From the dish name and what you added" : "From the dish name"} flags={named} />
      {result.flags.length === 0 && (
        <p className="item__note">
          Nothing on the list was visible in the photo or named in the dish. That is not a clear result, because of what a photo can&apos;t show.
        </p>
      )}
      {blind.length > 0 && (
        <section className="meal__part blind">
          <h3 className="part__h">A photo can&apos;t show</h3>
          <ul>
            {blind.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
          <p>Ask about these before you eat.</p>
        </section>
      )}
      <div className="rows">
        <DishFoods heading="h3" usual={usual} recipe={recipe} rules={rules} plate={meal.foods} added={meal.added} open={result.flags.length === 0} />
        <Row label={meal.foods.length || meal.added.length ? "Change the dish or its foods" : "Change the dish name"} onClick={() => onAction({ type: "change" })} />
      </div>
      {more}
    </article>
  );
}
