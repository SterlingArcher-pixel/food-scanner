import type { ReactNode } from "react";

/** The strip of fridge door across the top of every other screen, with the app's name on it in magnets. The tabs, where there are any, sit on it. */
export default function Band({ heading, children }: { /** True on a screen with no other top heading, where the name is it. */ heading?: boolean; children?: ReactNode }) {
  const Name = heading ? "h1" : "span";
  return (
    <div className={"band" + (children ? " band--tabs" : "")}>
      <Name className="sr">Second Beet</Name>
      {children}
    </div>
  );
}
