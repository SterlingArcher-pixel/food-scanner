import { Fact, More } from "@/components/Row";
import { foldLines, ingredientLines, type IngredientLine } from "@/lib/ingredient-lines";
import type { Flag } from "@/lib/rules/types";

const WORD = { avoid: "Avoid", check: "Check", ask: "Ask" } as const;
const Lines = ({ list }: { list: IngredientLine[] }) => (
  <ul className="facts">
    {list.map((l, i) => (
      <li key={i + l.text}>
        <Fact label={l.text} value={l.level && WORD[l.level]} tone={l.level} />
      </li>
    ))}
  </ul>
);

/** What's in a packaged food, one line to an ingredient. A line a flag came from says so. The others say nothing. */
export default function IngredientList({ text, flags, open }: { text: string; flags: Flag[]; /** Opened when there is no flag to read first. */ open?: boolean }) {
  const all = ingredientLines(text, flags);
  const { shown, hidden } = foldLines(all);
  if (!shown.length) return null;
  return (
    <More label="What the label lists" value={`${all.length} ${all.length === 1 ? "line" : "lines"}`} open={open}>
      <Lines list={shown} />
      {hidden.length > 0 && (
        <details className="rest">
          <summary>Show {hidden.length} more</summary>
          <Lines list={hidden} />
        </details>
      )}
    </More>
  );
}
