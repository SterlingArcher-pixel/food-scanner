"use client";

import { useEffect, type ReactNode } from "react";
import { AvoidIcon, CheckIcon, NoneIcon, RecallIcon } from "@/components/Icons";
import { buzz, wantsMotion } from "@/lib/effects";
import { NEVER_SAFE, NEVER_SAFE_MENU, resultState } from "@/lib/result-state";
import type { ItemResult, Mode } from "@/lib/rules/types";
import { sounds } from "@/lib/sound";

type Kind = "recall" | "avoid" | "check" | "none";
const ICON: Record<Kind, ReactNode> = { recall: <RecallIcon />, avoid: <AvoidIcon />, check: <CheckIcon />, none: <NoneIcon /> };

/** When the stamp lands, in milliseconds after the paper starts to come out. The stylesheet uses the same number. */
const LANDS = 900;

/** The stamp on a flagged food. The word beside it is already printed when it lands. */
function Stamp({ kind }: { kind: Kind }) {
  useEffect(() => {
    const id = setTimeout(
      () => {
        sounds.stamp();
        buzz(35);
      },
      wantsMotion() ? LANDS : 0,
    );
    return () => clearTimeout(id);
  }, []);
  return <span className="stamp">{ICON[kind]}</span>;
}

function Banner({ kind, first, children }: { kind: Kind; first: boolean; children: ReactNode }) {
  const Tag = first ? "h1" : "p";
  return (
    <Tag className={"verdict verdict--" + kind}>
      <span className="verdict__word">{children}</span>
      {kind === "none" ? <span className="verdict__mark">{ICON.none}</span> : first ? <Stamp kind={kind} /> : <span className="verdict__mark">{ICON[kind]}</span>}
    </Tag>
  );
}

/** The answer on one food in words. The same words are printed and announced. */
export function verdictWords(mode: Mode, r: ItemResult, ingredientsRead: boolean, recalled: boolean): string[] {
  const state = resultState(mode, r.name, r.text, r.flags.length, ingredientsRead);
  if (state === "empty") return [];
  const recall = recalled ? ["Possible recall"] : [];
  if (state === "flags") return [...recall, r.verdict === "avoid" ? "Avoid" : "Ask or check first"];
  // With a possible recall, a gray "No flags found" would read as the answer for the whole product.
  if (recalled) return recall;
  return [state === "no_flags" ? "No flags found" : state === "cant_tell" ? "Can't tell from a photo" : state === "name_only" ? "Only the name was checked" : "Not checked yet"];
}

/**
 * The overall answer on one food, the first thing out of the machine. It is always a shape and a word as well as a color.
 * Gray covers everything that isn't a warning, including a food that wasn't checked. Gray is printed and never stamped, and
 * it never says safe.
 */
export default function Verdict({ mode, r, ingredientsRead, recalled }: { mode: Mode; r: ItemResult; ingredientsRead: boolean; /** A recall names something like this product. */ recalled: boolean }) {
  const words = verdictWords(mode, r, ingredientsRead, recalled);
  const kinds = words.map((w): Kind => (w === "Possible recall" ? "recall" : w === "Avoid" ? "avoid" : w === "Ask or check first" ? "check" : "none"));
  return (
    <>
      {words.map((w, i) => (
        <Banner kind={kinds[i]} first={i === 0} key={w}>
          {w}
        </Banner>
      ))}
      {words[0] === "No flags found" && <p className="verdict__never">{mode === "product" ? NEVER_SAFE : NEVER_SAFE_MENU}</p>}
    </>
  );
}
