/* Word handling shared by the recall and outbreak matchers. Both sides of a comparison go through the same functions. */

/** Lowercased words, with accents and apostrophes removed. */
export function foldWords(s: unknown): string[] {
  return String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['\u2018\u2019`]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/**
 * A rough singular. It isn't grammar: it only has to give a plural and its singular the same result,
 * so "peaches" finds "peach" and "cookies" finds "cookie".
 */
export function stemWord(w: string): string {
  let s = w;
  if (s.length > 4 && s.endsWith("ies")) s = s.slice(0, -3) + "y";
  else if (s.length > 4 && /(ch|sh|x|ss|z|o)es$/.test(s)) s = s.slice(0, -2);
  else if (s.length > 3 && s.endsWith("s") && !/(ss|us|is)$/.test(s)) s = s.slice(0, -1);
  if (s.length >= 4 && s.endsWith("ie")) s = s.slice(0, -2) + "y";
  return s;
}
