"use client";

import { useEffect, type ReactNode } from "react";
import { AvoidIcon, CheckIcon, NoneIcon, RecallIcon } from "@/components/Icons";
import type { Tone } from "@/components/Screen";
import { buzz } from "@/lib/effects";
import { menuAnswer } from "@/lib/menu-answer";
import { NEVER_SAFE, NEVER_SAFE_MENU, resultState } from "@/lib/result-state";
import type { ItemResult, Mode } from "@/lib/rules/types";

type Kind = "recall" | "avoid" | "check" | "none";
const ICON: Record<Kind, ReactNode> = { recall: <RecallIcon />, avoid: <AvoidIcon />, check: <CheckIcon />, none: <NoneIcon /> };

/** The answer on one food in words. The same words are shown and announced. */
export function verdictWords(mode: Mode, r: ItemResult, ingredientsRead: boolean, recalled: boolean): string[] {
  const state = resultState(mode, r.name, r.text, r.flags.length, ingredientsRead);
  if (state === "empty") return [];
  const recall = recalled ? ["Possible recall"] : [];
  if (state === "flags") return [...recall, r.verdict === "avoid" ? "Avoid" : "Ask or check first"];
  // With a possible recall, a gray "No flags found" would read as the answer for the whole product.
  if (recalled) return recall;
  return [state === "no_flags" ? "No flags found" : state === "cant_tell" ? "Can't tell from a photo" : state === "name_only" ? "Only the name was checked" : "Not checked yet"];
}

const kindOf = (w: string): Kind => (w === "Possible recall" ? "recall" : w === "Avoid" ? "avoid" : w === "Ask or check first" ? "check" : "none");

interface Answer {
  mode: Mode;
  results: ItemResult[];
  ingredientsRead?: boolean;
  /** A recall names something like this product. */
  recalled?: boolean;
}

/** The answer's parts: one for a food, two when there is a possible recall as well, and one for a whole menu. */
function parts({ mode, results, ingredientsRead = true, recalled = false }: Answer): { kind: Kind; words: string }[] {
  if (results.length > 1) return [menuAnswer(results)];
  return results.length ? verdictWords(mode, results[0], ingredientsRead, recalled).map((words) => ({ kind: kindOf(words), words })) : [];
}

/** The band's color for an answer. Gray for anything that isn't a warning, including a food that wasn't checked. */
export function answerTone(a: Answer): Tone {
  const kind = parts(a)[0]?.kind ?? "none";
  return kind === "recall" ? "avoid" : kind;
}

/**
 * The answer, in the band at the top: a shape and words as well as a color. A flag's shape settles into place with one short buzz,
 * the same for every flag. Gray does neither, so nothing about "No flags found" feels like a pass, and it never says safe.
 */
export default function AnswerHead(a: Answer) {
  const said = parts(a);
  const flagged = said.length > 0 && said[0].kind !== "none";
  useEffect(() => {
    if (flagged) buzz(35);
  }, [flagged]);
  return (
    <>
      {said.map(({ kind, words }, i) => {
        const Tag = i === 0 ? "h1" : "p";
        return (
          <Tag className={`verdict verdict--${kind}${i ? " verdict--also" : ""}${words.length < 7 ? " verdict--short" : ""}`} key={words}>
            {ICON[kind]}
            <span className="verdict__word">{words}</span>
          </Tag>
        );
      })}
      {said[0]?.words.startsWith("No flags found") && (
        <p className="verdict__never">{a.results.length > 1 ? "No flags never means safe. Tap a dish to see why." : a.mode === "product" ? NEVER_SAFE : NEVER_SAFE_MENU}</p>
      )}
    </>
  );
}
