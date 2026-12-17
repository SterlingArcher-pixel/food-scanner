import { askClaude, DEFAULT_MODEL, inferPrompt, normalizeInfer } from "@/lib/claude";
import { claudeGuard } from "@/lib/claude-guard";
import { json } from "@/lib/http";
import { builtInConcepts } from "@/lib/rules/engine";

/** Ask Claude which unprinted ingredients each dish likely contains. Only dish text is sent. */
export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const passcode = process.env.SCAN_PASSCODE;
  const guard = claudeGuard({ apiKey, passcode, given: request.headers.get("x-scan-passcode") });
  if (guard) return json({ error: guard.error }, guard.status);

  let body: { dishes?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const dishes = (Array.isArray(body?.dishes) ? body.dishes : [])
    .filter((d): d is { name: string; text?: unknown } => !!d && typeof d === "object" && typeof (d as { name?: unknown }).name === "string")
    .slice(0, 60)
    .map((d) => ({ name: d.name.slice(0, 120), text: typeof d.text === "string" ? d.text.slice(0, 300) : "" }));
  if (!dishes.length) return json({ error: "bad_request" }, 400);

  const concepts = builtInConcepts();
  try {
    const raw = await askClaude({
      prompt: inferPrompt(concepts, dishes),
      apiKey: apiKey as string,
      model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
    });
    return json(normalizeInfer(raw, concepts.map((c) => c.id), dishes.length));
  } catch {
    return json({ error: "claude" }, 502);
  }
}
