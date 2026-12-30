import { foldLines, receiptLines, type ReceiptLine } from "@/lib/receipt-lines";
import Line from "@/components/Line";
import type { Flag } from "@/lib/rules/types";

const WORD = { avoid: "Avoid", check: "Check", ask: "Ask" } as const;
const Row = ({ l }: { l: ReceiptLine }) => (
  <li>
    <Line label={l.text} value={l.level && WORD[l.level]} tone={l.level} />
  </li>
);

/** What's in a packaged food, one line to an ingredient. A line a flag came from says so. The others say nothing. */
export default function IngredientList({ text, flags }: { text: string; flags: Flag[] }) {
  const { shown, hidden } = foldLines(receiptLines(text, flags));
  if (!shown.length) return null;
  return (
    <section className="part">
      <h3 className="part__h">What the label lists</h3>
      <ul className="lines">
        {shown.map((l, i) => (
          <Row l={l} key={i + l.text} />
        ))}
      </ul>
      {hidden.length > 0 && (
        <details className="more">
          <summary>Show {hidden.length} more</summary>
          <ul className="lines">
            {hidden.map((l, i) => (
              <Row l={l} key={i + l.text} />
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
