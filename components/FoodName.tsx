import type { CSSProperties, ReactNode } from "react";

/**
 * A food's name. Its longest word sets how big it can be, so a word is never cut in two on a narrow phone, and a very long name
 * is set smaller so the reasons stay close to the answer.
 */
export default function FoodName({ name, before, as: Tag = "h2" }: { name: string; /** A line above it, such as "This looks like". */ before?: string; as?: "h1" | "h2" }) {
  const longest = Math.max(...name.split(/[\s-]+/).map((w) => w.length));
  return (
    <Tag className={"name" + (name.length > 36 ? " name--long" : "")}>
      {before && <small>{before}</small>}
      <span style={{ "--w": longest } as CSSProperties}>{name}</span>
    </Tag>
  );
}

/** An answer and the food it is about, in one card: the answer on top, then the food's photo, its name and where it came from. */
export function FoodCard({ answer, name, from, photo }: { answer: ReactNode; name: string; from?: string; photo?: ReactNode }) {
  return (
    <div className="card">
      {answer}
      <div className="food">
        {photo}
        <div className="food__text">
          <FoodName name={name} />
          {from && <p className="hint">{from}</p>}
        </div>
      </div>
    </div>
  );
}
