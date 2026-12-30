import Link from "next/link";
import type { ReactNode } from "react";
import { GoIcon } from "@/components/Icons";

/** A line that leads somewhere: a name, what goes with it, and an arrow. */
export default function Row({ label, value, href, onClick }: { label: ReactNode; value?: ReactNode; href?: string; onClick?: () => void }) {
  const inside = (
    <>
      <span className="row__name">{label}</span>
      {value !== undefined && <span className="row__value">{value}</span>}
      <GoIcon />
    </>
  );
  return href ? (
    <Link className="row" href={href}>
      {inside}
    </Link>
  ) : (
    <button type="button" className="row" onClick={onClick}>
      {inside}
    </button>
  );
}

/** The same line, opening in place. Details sit behind one of these, one tap away. */
export function More({ label, value, open, as: Name = "span", children }: { label: string; value?: ReactNode; open?: boolean; /** Set when the line is also a heading. */ as?: "span" | "h3" | "h4"; children: ReactNode }) {
  return (
    <details className="more" open={open}>
      <summary className="row">
        <Name className="row__name">{label}</Name>
        {value !== undefined && <span className="row__value">{value}</span>}
        <GoIcon />
      </summary>
      <div className="more__in">{children}</div>
    </details>
  );
}

/** A line that only says something: a name and, at its right, a count or a flag's word. */
export function Fact({ label, value, tone }: { label: ReactNode; value?: ReactNode; tone?: "avoid" | "check" | "ask" }) {
  return (
    <div className={"fact" + (tone ? " fact--flag" : "")}>
      <span className="fact__name">{label}</span>
      {value !== undefined && <span className={"fact__value" + (tone ? " pill pill--" + (tone === "avoid" ? "avoid" : "check") : "")}>{value}</span>}
    </div>
  );
}
