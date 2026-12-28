"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BarcodeIcon } from "@/components/Icons";
import { MEDS } from "@/lib/rules/data";
import { activeRules, coverage } from "@/lib/rules/engine";
import type { MedId, Profile } from "@/lib/rules/types";

export type SetupStep = "welcome" | "meds" | "team" | "done";

/** The second line of each choice: what it says on the bottle or box. */
const BRANDS: Record<MedId, string> = {
  tac: "Prograf, or generic capsules",
  tacxr: "Envarsus XR, Astagraf XL",
  cyc: "Neoral, Gengraf, Sandimmune",
  sir: "Rapamune",
  evr: "Zortress",
  myc: "CellCept",
  oth: "Steroids, methotrexate, biologics, chemo. You still get every food-safety check.",
};

/** "A", "A and B", "A, B and C". */
function listNames(names: string[]): string {
  if (names.length < 2) return names.join("");
  return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
}

function Steps({ n }: { n: 1 | 2 }) {
  return (
    <div className="setup__steps">
      <span className="setup__stepno">{`Step ${n} of 2`}</span>
      <div className="setup__bar" aria-hidden="true">
        <span className="on" />
        <span className={n === 2 ? "on" : undefined} />
      </div>
    </div>
  );
}

/**
 * The questions a person answers once, on their first visit: which medications, and whether their care team gave them
 * a food list. One question per screen. The header button on the main screen opens the same questions again.
 * Answers are handed back on Finish and never leave the phone.
 */
export default function Setup({
  profile,
  firstTime,
  initialStep,
  boot,
  photo,
  onSave,
  onSkip,
  onClose,
  onScan,
}: {
  /** The answers saved so far. */
  profile: Profile;
  /** True on the first visit: starts with the welcome screen and offers to skip. */
  firstTime: boolean;
  initialStep?: SetupStep;
  /** Set on the copy the server sends, which CSS shows only on a first visit. */
  boot?: boolean;
  /** True when the barcode camera can hand off to a photo, so it works for a plate or a menu as well as a package. */
  photo?: boolean;
  onSave: (p: Profile) => void;
  onSkip: () => void;
  /** Leaves for the main screen. */
  onClose: () => void;
  /** Leaves for the main screen and opens the barcode camera. */
  onScan: () => void;
}) {
  const [step, setStep] = useState<SetupStep>(initialStep ?? (firstTime ? "welcome" : "meds"));
  const [meds, setMeds] = useState<MedId[]>(profile.meds);
  const [hasList, setHasList] = useState<boolean | null>(profile.team.trim() ? true : null);
  const [team, setTeam] = useState(profile.team);

  // Each step is a new screen. Start it at the top, with its question focused so a screen reader reads it out.
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    window.scrollTo(0, 0);
    heading.current?.focus();
  }, [step]);

  const answers: Profile = { meds, team: hasList ? team : "" };
  const toggle = (id: MedId, on: boolean) => setMeds(MEDS.map((m) => m.id).filter((m) => (m === id ? on : meds.includes(m))));

  let body;
  if (step === "welcome") {
    body = (
      <>
        <h1 ref={heading} tabIndex={-1}>
          Let&apos;s set up what to check for you
        </h1>
        <p className="setup__lead">Two quick questions. It takes about a minute.</p>
        <ol className="setup__plan">
          <li>
            <span className="setup__num" aria-hidden="true">
              1
            </span>
            <span>
              <b>Your medications</b>
              <span className="hint">So the app knows which foods matter for you</span>
            </span>
          </li>
          <li>
            <span className="setup__num" aria-hidden="true">
              2
            </span>
            <span>
              <b>Your care team&apos;s food list</b>
              <span className="hint">Only if they gave you one</span>
            </span>
          </li>
        </ol>
        <p className="notice">
          <strong>Private.</strong> Your answers stay on this phone. They are never sent anywhere.
        </p>
        <div className="setup__foot setup__foot--stack">
          <button type="button" className="btn btn--big" onClick={() => setStep("meds")}>
            Get started
          </button>
          {firstTime && (
            <>
              <button type="button" className="linkbtn" onClick={onSkip}>
                Skip for now
              </button>
              <p className="hint">If you skip, the app checks food-safety rules only.</p>
            </>
          )}
        </div>
      </>
    );
  } else if (step === "meds") {
    body = (
      <>
        <Steps n={1} />
        <h1 ref={heading} tabIndex={-1} id="setup-q">
          Which of these do you take?
        </h1>
        <p className="setup__lead">Tick every one you take. The name is on your pill bottle or box.</p>
        <p className="hint setup__why">Only these have medication rules in the app. Everyone gets the food-safety checks.</p>
        <div className="opts" role="group" aria-labelledby="setup-q">
          {MEDS.map((m) => (
            <label className="opt" key={m.id} htmlFor={"setup-" + m.id}>
              <input type="checkbox" id={"setup-" + m.id} checked={meds.includes(m.id)} onChange={(e) => toggle(m.id, e.target.checked)} />
              <span className="opt__text">
                <span className="opt__name">{m.name}</span>
                <span className="opt__sub">{BRANDS[m.id]}</span>
              </span>
            </label>
          ))}
        </div>
        <div className="setup__foot">
          <button type="button" className="btn btn--ghost btn--big" onClick={() => (firstTime ? setStep("welcome") : onClose())}>
            Back
          </button>
          <button type="button" className="btn btn--big grow" onClick={() => setStep("team")}>
            Next
          </button>
        </div>
      </>
    );
  } else if (step === "team") {
    body = (
      <>
        <Steps n={2} />
        <h1 ref={heading} tabIndex={-1} id="setup-q">
          Did your care team give you a list of foods to avoid?
        </h1>
        <p className="setup__lead">Some teams hand out a sheet. If yours did, add those foods and the app will flag them too.</p>
        <div className="opts" role="radiogroup" aria-labelledby="setup-q">
          <label className="opt" htmlFor="setup-list-yes">
            <input type="radio" name="setup-list" id="setup-list-yes" checked={hasList === true} onChange={() => setHasList(true)} />
            <span className="opt__name">Yes, I have a list</span>
          </label>
          <label className="opt" htmlFor="setup-list-no">
            <input type="radio" name="setup-list" id="setup-list-no" checked={hasList === false} onChange={() => setHasList(false)} />
            <span className="opt__name">No, or not yet</span>
          </label>
        </div>
        {hasList && (
          <div>
            <label className="field" htmlFor="setup-team">
              Foods on your list <span className="hint">One food on each line</span>
            </label>
            <textarea id="setup-team" rows={5} spellCheck={false} value={team} onChange={(e) => setTeam(e.target.value)} />
          </div>
        )}
        <p className="hint">You can add to this or change it later.</p>
        <div className="setup__foot">
          <button type="button" className="btn btn--ghost btn--big" onClick={() => setStep("meds")}>
            Back
          </button>
          <button
            type="button"
            className="btn btn--big grow"
            onClick={() => {
              onSave(answers);
              setStep("done");
            }}
          >
            Finish
          </button>
        </div>
      </>
    );
  } else {
    const rules = activeRules(answers);
    const n = (kind: string) => rules.filter((r) => r.kind === kind).length;
    // What each part looks for. A count of rules undersells it: one rule can stand for dozens of foods.
    const looksFor = (kind: string) => coverage(rules.filter((r) => r.kind === kind), meds);
    const drug = looksFor("drug");
    const food = looksFor("food");
    const chosen = MEDS.filter((m) => m.id !== "oth" && meds.includes(m.id)).map((m) => m.name);
    const foods = n("team");
    body = (
      <>
        <h1 ref={heading} tabIndex={-1}>
          You&apos;re set up
        </h1>
        <div className="summary">
          <div className="summary__row">
            <b>{chosen.length ? listNames(chosen) : meds.includes("oth") ? "Something else, or none of these" : "No medication chosen"}</b>
            <span className="hint">
              {chosen.length ? `Looks for ${drug.names} food, drink and supplement names, and ${drug.dishes} dishes and drinks` : "Medication rules are off"}
            </span>
          </div>
          <div className="summary__row">
            <b>Food safety for a weakened immune system</b>
            <span className="hint">{`Looks for ${food.names} food names and ${food.dishes} dishes, from CDC and USDA guidance`}</span>
          </div>
          {foods > 0 && (
            <div className="summary__row">
              <b>Your care team&apos;s list</b>
              <span className="hint">{`${foods} ${foods === 1 ? "food" : "foods"}`}</span>
            </div>
          )}
        </div>
        <Link className="setup__link" href="/rules">
          See every rule and where it comes from
        </Link>
        <p className="notice">
          <strong>Not medical advice.</strong> A result of No flags found never means safe. Your care team&apos;s instructions come first.
        </p>
        <div className="setup__foot setup__foot--stack">
          <button type="button" className="scanbtn" onClick={onScan}>
            <BarcodeIcon />
            Scan
          </button>
          {firstTime && <p className="setup__cap">{photo ? "Scan your first food" : "Scan your first barcode"}</p>}
          <button type="button" className="linkbtn" onClick={onClose}>
            Go to the main screen
          </button>
          <p className="hint">To change your answers later, tap the button at the top right of the main screen.</p>
        </div>
      </>
    );
  }

  return (
    <div className={"setup" + (boot ? " setup--boot" : "")}>
      <div className="setup__band">
        <div className="wrap">
          <span className="setup__brand">Food scanner</span>
        </div>
      </div>
      <main className="setup__body wrap">{body}</main>
    </div>
  );
}
