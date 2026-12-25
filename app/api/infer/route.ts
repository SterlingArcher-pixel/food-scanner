import { clientKey, passcodeAttempts } from "@/lib/attempts";
import { askClaude, DEFAULT_MODEL, fitDishes, inferPrompt, normalizeInfer } from "@/lib/claude";
import { claudeGuard } from "@/lib/claude-guard";
import { json } from "@/lib/http";
import { MENU_MAX_LINES } from "@/lib/limits";
import { builtInConcepts, tidyHeading } from "@/lib/rules/engine";

/** Ask Claude which unprinted ingredients each dish likely contains. Only menu text is sent: each dish and the heading it sits under. */
export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const passcode = process.env.SCAN_PASSCODE;
  const who = clientKey(request);
  if (passcodeAttempts.blocked(who)) return json({ error: "too_many" }, 429);
  const guard = claudeGuard({ apiKey, passcode, given: request.headers.get("x-scan-passcode") });
  if (guard) {
    if (guard.status === 401) passcodeAttempts.fail(who);
    return json({ error: guard.error }, guard.status);
  }

  let body: { dishes?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const all = (Array.isArray(body?.dishes) ? body.dishes : [])
    .filter((d): d is { name: string; text?: unknown; section?: unknown } => !!d && typeof d === "object" && typeof (d as { name?: unknown }).name === "string")
    .slice(0, MENU_MAX_LINES)
    .map((d) => ({
      name: d.name.slice(0, 120),
      text: typeof d.text === "string" ? d.text.slice(0, 300) : "",
      section: typeof d.section === "string" ? tidyHeading(d.section) : "",
    }));
  if (!all.length) return json({ error: "bad_request" }, 400);
  // Only whole dishes are sent. `checked` tells the screen how many were, so a long menu isn't read as fully covered.
  const dishes = all.slice(0, fitDishes(all));

  const concepts = builtInConcepts();
  try {
    const raw = await askClaude({
      prompt: inferPrompt(concepts, dishes),
      apiKey: apiKey as string,
      model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
    });
    return json({ ...normalizeInfer(raw, concepts.map((c) => c.id), dishes.length), checked: dishes.length });
  } catch {
    return json({ error: "claude" }, 502);
  }
}
