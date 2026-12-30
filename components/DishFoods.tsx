import { Fragment } from "react";
import { More } from "@/components/Row";
import { groupFoods } from "@/lib/dish-foods";
import type { RecipeAnswer } from "@/lib/recipe-lookup";
import { ruleForFood } from "@/lib/rules/engine";
import type { PlateFood, Rule, UsualFood } from "@/lib/rules/types";

/** Foods as one line of text. One that a rule is about is marked. */
function Foods({ list, rules }: { list: UsualFood[]; rules: Rule[] }) {
  return list.map((f, i) => (
    <Fragment key={f.name}>
      {i > 0 && ", "}
      {ruleForFood(f, rules) ? <mark>{f.name}</mark> : f.name}
    </Fragment>
  ));
}

/**
 * What a dish probably holds: what the photo showed, then what such a dish is commonly made with, split by whether it goes
 * in before or after the heat. It is a guess about a kind of dish, and says so. It never takes a flag away.
 */
export default function DishFoods({
  usual,
  recipe,
  rules,
  plate = [],
  added = [],
  heading: H = "h3",
  open,
}: {
  usual: UsualFood[];
  /** USDA's answer for this dish. Null when it hasn't been asked. */
  recipe: RecipeAnswer | null;
  rules: Rule[];
  plate?: PlateFood[];
  added?: string[];
  heading?: "h3" | "h4";
  /** Opened from the start, for someone who has just asked for it. */
  open?: boolean;
}) {
  const g = groupFoods(usual, [...plate.map((f) => f.name), ...added], rules);
  const guesses = [...g.usually, ...g.sometimes, ...g.late];
  const onPlate = [...plate.filter((f) => f.sure).map((f) => f.name), ...added, ...plate.filter((f) => !f.sure).map((f) => f.name + " (not sure)")];
  if (!guesses.length && !onPlate.length && !recipe) return null;
  // A "usually" that a rule is about already has a card of its own. A "sometimes" has only this line.
  const asks = guesses.filter((f) => f.often === "sometimes").flatMap((f) => {
    const rule = ruleForFood(f, rules);
    return rule?.ask ? [{ name: f.name, ask: rule.ask }] : [];
  });
  const usda = recipe?.status === "found" ? recipe.recipe : null;
  const claude = guesses.some((f) => f.by === "claude");
  return (
    <section className="made">
      <More as={H} label="What's probably in it" open={open}>
        <dl>
          {onPlate.length > 0 && (
            <div>
              <dt>On the plate</dt>
              <dd>{onPlate.join(", ")}</dd>
            </div>
          )}
          {g.usually.length > 0 && (
            <div>
              <dt>Usually</dt>
              <dd>
                <Foods list={g.usually} rules={rules} />
              </dd>
            </div>
          )}
          {g.sometimes.length > 0 && (
            <div>
              <dt>Sometimes</dt>
              <dd>
                <Foods list={g.sometimes} rules={rules} />
              </dd>
            </div>
          )}
          {g.late.length > 0 && (
            <div>
              <dt>Added after cooking</dt>
              <dd>
                <Foods list={g.late} rules={rules} />
                <span className="hint">If it has any of these, the heat didn&apos;t reach them, so ask about them first.</span>
              </dd>
            </div>
          )}
        </dl>
        <p className="hint">
          {usda && (
            <>
              From USDA&apos;s {usda.versions ? `${usda.versions} recipes for this dish, such as` : "recipe for"}{" "}
              <a href={usda.url} target="_blank" rel="noreferrer">
                {usda.dish}
              </a>
              {claude ? ", with Claude's guess for the rest. " : ". "}
              {usda.leftOut && `It doesn't cover "${usda.leftOut}". `}
            </>
          )}
          {recipe?.status === "none" && "USDA has no recipe under this name. "}
          {recipe?.status === "down" && "Couldn't load USDA's recipes right now. "}
          {!usda && claude && "This is Claude's guess. "}
          {guesses.length > 0 && "It shows what's common in this dish, not what is in yours."}
        </p>
      </More>
      {/* A "sometimes" a rule is about has no card, so its question stays in view. */}
      {asks.map((a) => (
        <p key={a.name}>
          If it has {a.name}, ask: {a.ask}
        </p>
      ))}
    </section>
  );
}
