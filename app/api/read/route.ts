import { clientKey, passcodeAttempts } from "@/lib/attempts";
import { askClaude, DEFAULT_MODEL, normalizeScan, scanPrompt } from "@/lib/claude";
import { claudeGuard } from "@/lib/claude-guard";
import { json } from "@/lib/http";
import { builtInConcepts } from "@/lib/rules/engine";

/** Read a label or menu photo. The photo goes to Claude and is not stored. No profile data is sent or accepted. */
export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const passcode = process.env.SCAN_PASSCODE;
  const given = request.headers.get("x-scan-passcode");

  const who = clientKey(request);
  if (passcodeAttempts.blocked(who)) return json({ error: "too_many" }, 429);
  const early = claudeGuard({ apiKey, passcode, given });
  if (early) {
    if (early.status === 401) passcodeAttempts.fail(who);
    return json({ error: early.error }, early.status);
  }

  let body: { base64?: unknown; mediaType?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  const base64 = typeof body?.base64 === "string" ? body.base64 : "";
  const mediaType = typeof body?.mediaType === "string" ? body.mediaType : "";
  if (!base64 || !/^image\/(jpeg|png|webp|gif)$/.test(mediaType)) return json({ error: "bad_request" }, 400);

  const sized = claudeGuard({ apiKey, passcode, given, base64 });
  if (sized) return json({ error: sized.error }, sized.status);

  const concepts = builtInConcepts();
  try {
    const raw = await askClaude({
      prompt: scanPrompt(concepts),
      image: { mediaType, base64 },
      apiKey: apiKey as string,
      model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
    });
    return json(normalizeScan(raw, concepts.map((c) => c.id)));
  } catch {
    return json({ error: "claude" }, 502);
  }
}
