import { recipeSource, type FoundRecipe } from "@/lib/messages";

/** Under a recipe's result: what its list can't say, and where the list came from. */
export default function RecipeNotes({ notes, source }: { notes: string[]; source: FoundRecipe | null }) {
  return (
    <>
      <section className="meal__part blind">
        <h4 className="meal__h">The ingredient list can&apos;t say</h4>
        {notes.length > 0 && (
          <ul>
            {notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
        <p>Only the ingredients were checked. The steps weren&apos;t read, so how it&apos;s cooked and stored is up to you.</p>
      </section>
      {source && (
        <p className="source-line">
          From{" "}
          <a href={source.url} target="_blank" rel="noreferrer">
            {source.site}
          </a>
          . {recipeSource(source)}
        </p>
      )}
    </>
  );
}
