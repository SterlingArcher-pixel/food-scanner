"use client";

import Link from "next/link";
import RulesTable, { SourceList } from "@/components/RulesTable";
import Screen from "@/components/Screen";
import { MEDS, RULES } from "@/lib/rules/data";
import { coverage } from "@/lib/rules/engine";
import { useSavedProfile } from "@/lib/use-saved-profile";

/** Everything the built-in rules look for, with every medication counted. One rule can stand for dozens of foods, so the rule count alone undersells it. */
const TOTAL = coverage(
  RULES,
  MEDS.map((m) => m.id),
);

/** How the app decides, every rule and every source. Kept off the main screen so that screen stays short. */
export default function RulesPage() {
  // The profile is read from this phone only to mark which rules are on for it.
  const profile = useSavedProfile();
  return (
    <Screen
      name="rules"
      screen="rules"
      backHref="/"
      head={<h1>How it decides</h1>}
      keys={
        <Link className="btn btn--big" href="/">
          Check a food
        </Link>
      }
    >
      <div className="about">
        <div>
          <p className="lead">
            Scan a barcode, a label, a menu or a plate of food. It flags foods that interact with your medication or carry a higher
            infection risk, and it shows the source of every rule.
          </p>
          <div className="steps">
            <div className="step">
              <span className="n">Step 1</span>
              <b>Reads the product</b>A barcode pulls the ingredient list from Open Food Facts, then from USDA FoodData
              Central, then, for supplements and herbal products, from NIH&apos;s Dietary Supplement Label Database. A
              photo is read by an outside AI service, which normally deletes it within 30 days. Whatever is in the picture is sent, so keep names, tray cards and prescription labels out of it. You can correct either before you rely on the result.
            </div>
            <div className="step">
              <span className="n">Step 2</span>
              <b>Matches a fixed rule list</b>The AI only names ingredients. It never decides what&apos;s risky. A fixed
              list built from official guidance and published studies does the flagging.
            </div>
            <div className="step">
              <span className="n">Step 3</span>
              <b>Shows its work</b>Every flag names its source and how sure the match is. Recall and outbreak results
              link to the agency&apos;s own page and say when they were checked.
            </div>
          </div>
        </div>
        <div>
          <h2>What the three levels mean</h2>
          <ul className="srcs">
            <li>
              <b>Avoid:</b> an FDA drug label or CDC says to avoid it.
            </li>
            <li>
              <b>Check:</b> an FDA drug label or CDC says to take care, such as watching the amount or the timing.
            </li>
            <li>
              <b>Ask your team:</b> a transplant center&apos;s handout, the National Kidney Foundation&apos;s list or a published
              study names it, and no FDA drug label does. Centers differ.
            </li>
            <li>
              <b>Turmeric and ginger</b> are flagged only where they are the main ingredient: a supplement, a shot, juice or
              tea, or the spice or root itself. UCLA says to limit them without saying how much, and the published case of high
              tacrolimus levels followed a large daily amount, so a dish seasoned with them is not flagged.
            </li>
          </ul>
        </div>
        <p>
          The {RULES.length} rules look for {TOTAL.names} food and ingredient names and {TOTAL.dishes} dishes and drinks, from {TOTAL.sources}{" "}
          sources. A rule that is on for you is marked in the table.
        </p>
        <RulesTable profile={profile} />
        <SourceList />
        <p className="limits">
          <strong>Limits:</strong> many recalls don&apos;t print a barcode, and one that does may cover only some lots, so a recall
          result is a possible match and you compare the lot code yourself. CDC&apos;s list of notices doesn&apos;t say which outbreaks have ended, so
          notices from the last six months are shown. Open Food Facts is volunteer-maintained and has gaps. NIH records
          what a supplement label says and doesn&apos;t check it, and a label there can be years old. A photo of a meal
          shows only what is on top. It can&apos;t show what is mixed in, whether cheese or juice is pasteurized, or
          whether food is cooked through, so a meal photo asks for the dish&apos;s name and never ends as No flags found.
          Drug-to-drug interactions are out of scope on purpose.
        </p>
      </div>
    </Screen>
  );
}
