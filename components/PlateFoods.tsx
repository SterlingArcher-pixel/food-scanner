import { useRef, useState, type ReactNode } from "react";
import { ADDED_CHARS, type MealAction, type MealState } from "@/lib/meal";

/** One tap for what a photo most often misses. Each is a kind of food some rule, or a line under the result, is about. */
const QUICK = ["Meat", "Fish or shellfish", "Egg", "Cheese", "Sauce or dressing"];

/**
 * What the photo reader saw, for the person to correct before anything is checked. Food mixed into a dish is easy to miss
 * in a photo, and the person eating it usually knows.
 */
export default function PlateFoods({
  meal,
  draft,
  onDraft,
  onAction,
  second,
}: {
  meal: MealState;
  /** What is typed in the box but not added yet. The card holds it, so tapping its main button adds it too. */
  draft: string;
  onDraft: (text: string) => void;
  onAction: (a: MealAction) => void;
  /** The button that adds a second photo of the same plate. Left out once there is one, and when photo reading is off. */
  second?: ReactNode;
}) {
  // Said aloud after a tap, because the button that was tapped is gone.
  const [said, setSaid] = useState("");
  const box = useRef<HTMLElement>(null);
  const act = (a: MealAction, line: string) => {
    onAction(a);
    setSaid(line);
    // Keeps a keyboard or a screen reader in this list, without moving the page.
    box.current?.focus({ preventScroll: true });
  };
  const rows = meal.foods.length + meal.added.length > 0;
  const has = (q: string) => [...meal.added, ...meal.foods.filter((f) => f.sure).map((f) => f.name)].some((f) => f.toLowerCase() === q.toLowerCase());
  return (
    <section className="plate" ref={box} tabIndex={-1} aria-label="Foods on the plate">
      {rows && (
        <>
          <h2 className="part__h">{meal.photos === 2 ? "What the photos show" : "What the photo shows"}</h2>
          <ul className="plate__list">
            {meal.foods.map((f) =>
              f.sure ? (
                <li key={f.name}>
                  <span>{f.name}</span>
                  <button type="button" className="chip" aria-label={`Remove ${f.name}`} onClick={() => act({ type: "food", food: f.name, keep: false }, `${f.name} removed.`)}>
                    Remove
                  </button>
                </li>
              ) : (
                <li key={f.name}>
                  <span>Could be {f.name}</span>
                  <span className="plate__pair">
                    <button type="button" className="chip" aria-label={`Yes, there is ${f.name}`} onClick={() => act({ type: "food", food: f.name, keep: true }, `${f.name} added.`)}>
                      Yes
                    </button>
                    <button type="button" className="chip" aria-label={`No, there is no ${f.name}`} onClick={() => act({ type: "food", food: f.name, keep: false }, `${f.name} removed.`)}>
                      No
                    </button>
                  </span>
                </li>
              ),
            )}
            {meal.added.map((name) => (
              <li key={"added " + name}>
                <span>
                  {name} <span className="hint">You added</span>
                </span>
                <button type="button" className="chip" aria-label={`Remove ${name}`} onClick={() => act({ type: "food", food: name, keep: false }, `${name} removed.`)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <h2 className="part__h">Did it miss anything?</h2>
      {second && (
        <div className="plate__second">
          {second}
          <span className="hint">From another angle, or after you stir it.</span>
        </div>
      )}
      <div className="plate__quick">
        {QUICK.filter((q) => !has(q)).map((q) => (
          <button type="button" className="chip" key={q} onClick={() => act({ type: "add", food: q.toLowerCase() }, `${q} added.`)}>
            {q}
          </button>
        ))}
      </div>
      <form
        className="formrow"
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.trim()) return;
          act({ type: "add", food: draft }, `${draft.trim()} added.`);
          onDraft("");
        }}
      >
        <div className="formrow__box">
          <label className="field" htmlFor="plate-add">
            Or name it
          </label>
          <input type="text" id="plate-add" autoComplete="off" maxLength={ADDED_CHARS} value={draft} onChange={(e) => onDraft(e.target.value)} />
        </div>
        <button type="submit" className="btn btn--ghost">
          Add
        </button>
      </form>
      <p className="sr" role="status">
        {said}
      </p>
    </section>
  );
}
