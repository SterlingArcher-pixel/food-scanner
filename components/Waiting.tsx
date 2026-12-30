import type { ReactNode } from "react";

/**
 * What a read looks like while it runs: the thing itself in the same frame the camera has, and the steps, each real. There is no
 * bar that fills up, because nobody knows how long a read will take.
 */
export default function Waiting({ picture, moving, steps, at }: { picture?: ReactNode; /** True while a light passes over the picture. */ moving: boolean; steps: string[]; /** The step that is running. The ones before it are finished. */ at: number }) {
  return (
    <section className="waiting" aria-label="Progress">
      <div className={"frame" + (picture ? " frame--full" : "")}>
        {picture}
        {moving && <span className="frame__light" aria-hidden="true" />}
        <span className="frame__corners" aria-hidden="true" />
      </div>
      <ol className="stages">
        {steps.map((s, i) => (
          <li key={s} className={i < at ? "is-done" : i === at ? "is-now" : undefined} aria-current={i === at ? "step" : undefined}>
            {s}
          </li>
        ))}
      </ol>
    </section>
  );
}
