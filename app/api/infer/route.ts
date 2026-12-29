import { claudeReads, clientKey, passcodeAttempts } from "@/lib/attempts";
import { askClaude, ClaudeError, claudeFailure, claudeLogLine, DEFAULT_MODEL, dishPrompt, fitDishes, inferPrompt, normalizeInfer, normalizeUsual, type ClaudeReport } from "@/lib/claude";
import { claudeGuard } from "@/lib/claude-guard";
import { json } from "@/lib/http";
import { MENU_MAX_LINES, PASSCODE_ON } from "@/lib/limits";
import { builtInConcepts, tidyHeading } from "@/lib/rules/engine";

/**
 * Ask Claude which unprinted ingredients each dish likely contains. Only menu text is sent: each dish and the heading it
 * sits under. With `detail`, one dish is asked about by itself and comes back with everything it is commonly made with.
 */
export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const passcode = process.env.SCAN_PASSCODE;
  const who = clientKey(request);
  if (passcodeAttempts.blocked(who)) return json({ error: "too_many" }, 429);
  const guard = claudeGuard({ apiKey, passcode, given: request.headers.get("x-scan-passcode"), needPasscode: PASSCODE_ON });
  if (guard) {
    if (guard.status === 401) passcodeAttempts.fail(who);
    return json({ error: guard.error }, guard.status);
  }

  let body: { dishes?: unknown; detail?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const detail = body?.detail === true;
  const all = (Array.isArray(body?.dishes) ? body.dishes : [])
    .filter((d): d is { name: string; text?: unknown; section?: unknown } => !!d && typeof d === "object" && typeof (d as { name?: unknown }).name === "string")
    .slice(0, detail ? 1 : MENU_MAX_LINES)
    .map((d) => ({
      name: d.name.slice(0, 120),
      text: typeof d.text === "string" ? d.text.slice(0, 300) : "",
      section: typeof d.section === "string" ? tidyHeading(d.section) : "",
    }));
  if (!all.length) return json({ error: "bad_request" }, 400);
  if (!PASSCODE_ON && !claudeReads.take(who)) {
    console.warn("[infer] refused reason=limit");
    return json({ error: "too_many_reads" }, 429);
  }
  // Only whole dishes are sent. `checked` tells the screen how many were, so a long menu isn't read as fully covered.
  const dishes = all.slice(0, fitDishes(all));

  const concepts = builtInConcepts();
  const started = Date.now();
  let report: ClaudeReport | undefined;
  try {
    const raw = await askClaude({
      prompt: detail ? dishPrompt(concepts, dishes[0]) : inferPrompt(concepts, dishes),
      apiKey: apiKey as string,
      model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
      report: (r) => {
        report = r;
      },
    });
    const ids = concepts.map((c) => c.id);
    const made = detail ? normalizeUsual((raw as { usual?: unknown } | null)?.usual, ids) : null;
    const found = made ? { items: made.usual.length ? [{ line: 1, ...made }] : [] } : normalizeInfer(raw, ids, dishes.length);
    console.log(claudeLogLine("infer", { ok: true, kind: "infer", ms: Date.now() - started, report }));
    return json({ ...found, checked: dishes.length });
  } catch (e) {
    // Same as the photo route: the phone gets the kind of failure, and the log keeps the exact cause and no dish.
    const { detail, why, requestId } = e instanceof ClaudeError ? e : { detail: "unknown", why: undefined, requestId: undefined };
    console.warn(claudeLogLine("infer", { ok: false, detail, why, requestId, ms: Date.now() - started, report }));
    return json({ error: claudeFailure(detail) }, 502);
  }
}
