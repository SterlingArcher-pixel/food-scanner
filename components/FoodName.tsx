import type { CSSProperties, ReactNode } from "react";

/**
 * A food's name in the receipt's tall letters. Its longest word sets how big they can be, so a word is never cut in two on a
 * narrow phone, and a very long name is printed smaller so the reasons stay close to the answer.
 */
export default function FoodName({ name, before, as: Tag = "h2", beside }: { name: string; /** A line above it, such as "This looks like". */ before?: string; as?: "h1" | "h2"; /** What sits at its right: the photo. */ beside?: ReactNode }) {
  const longest = Math.max(...name.split(/[\s-]+/).map((w) => w.length));
  return (
    <div className="named">
      <Tag className={"tall item__name" + (name.length > 36 ? " item__name--long" : "")}>
        {before && <small>{before}</small>}
        <span style={{ "--w": longest } as CSSProperties}>{name}</span>
      </Tag>
      {beside}
    </div>
  );
}
