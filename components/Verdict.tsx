import type { ReactNode } from "react";
import { AvoidIcon, CheckIcon, NoneIcon, RecallIcon } from "@/components/Icons";
import { NEVER_SAFE, NEVER_SAFE_MENU, resultState } from "@/lib/result-state";
import type { ItemResult, Mode } from "@/lib/rules/types";

type Kind = "recall" | "avoid" | "check" | "none";
const ICON: Record<Kind, ReactNode> = { recall: <RecallIcon />, avoid: <AvoidIcon />, check: <CheckIcon />, none: <NoneIcon /> };

function Banner({ kind, children }: { kind: Kind; children: ReactNode }) {
  return (
    <p className={"verdict verdict--" + kind}>
      <span className="verdict__mark">{ICON[kind]}</span>
      {children}
    </p>
  );
}

/**
 * The overall answer on one food, across the top of the paper. It is always a shape and a word as well as a color.
 * Gray covers everything that isn't a warning, including a food that wasn't checked, and it never says safe.
 */
export default function Verdict({ mode, r, ingredientsRead, recalled }: { mode: Mode; r: ItemResult; ingredientsRead: boolean; /** A recall names something like this product. */ recalled: boolean }) {
  const state = resultState(mode, r.name, r.text, r.flags.length, ingredientsRead);
  const recall = recalled && <Banner kind="recall">Possible recall</Banner>;
  if (state === "empty") return null;
  if (state === "flags")
    return (
      <>
        {recall}
        <Banner kind={r.verdict}>{r.verdict === "avoid" ? "Avoid" : "Ask or check first"}</Banner>
      </>
    );
  // With a possible recall, a gray "No flags found" would read as the answer for the whole product.
  if (recall) return recall;
  return (
    <>
      <Banner kind="none">
        {state === "no_flags" ? "No flags found" : state === "cant_tell" ? "Can't tell from a photo" : state === "name_only" ? "Only the name was checked" : "Not checked yet"}
      </Banner>
      {state === "no_flags" && <p className="verdict__never">{mode === "product" ? NEVER_SAFE : NEVER_SAFE_MENU}</p>}
    </>
  );
}
