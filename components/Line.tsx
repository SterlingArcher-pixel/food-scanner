import Link from "next/link";
import type { ReactNode } from "react";

/** One printed line: a name on the left, dots across, and what goes with it on the right, like an item and its price. */
export default function Line({ label, value, href, onClick, tone }: { label: ReactNode; value?: ReactNode; href?: string; onClick?: () => void; tone?: "avoid" | "check" | "ask" }) {
  const body = (
    <>
      <span className="line__name">{label}</span>
      <span className="line__dots" aria-hidden="true" />
      {value !== undefined && <span className="line__value">{value}</span>}
      {(href || onClick) && <span className="line__go" aria-hidden="true" />}
    </>
  );
  const cls = "line" + (tone ? " line--" + (tone === "avoid" ? "avoid" : "check") : "");
  if (href)
    return (
      <Link className={cls + " line--tap"} href={href}>
        {body}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" className={cls + " line--tap"} onClick={onClick}>
        {body}
      </button>
    );
  return <div className={cls}>{body}</div>;
}
