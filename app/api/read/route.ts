import { claudeReads, clientKey, passcodeAttempts } from "@/lib/attempts";
import { askClaude, ClaudeError, claudeFailure, claudeLogLine, DEFAULT_MODEL, normalizeScan, scanPrompt, type ClaudeReport } from "@/lib/claude";
import { claudeGuard } from "@/lib/claude-guard";
import { json } from "@/lib/http";
import { PASSCODE_ON } from "@/lib/limits";
import { builtInConcepts } from "@/lib/rules/engine";

/**
 * Read a photo of a label, a menu or a plate of food. The photo goes to Claude and is not stored. No profile data is
 * sent or accepted. Each read leaves one log line saying how it went and how long it took, with nothing from the photo.
 */
export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const passcode = process.env.SCAN_PASSCODE;
  const given = request.headers.get("x-scan-passcode");

  const who = clientKey(request);
  if (passcodeAttempts.blocked(who)) return json({ error: "too_many" }, 429);
  const early = claudeGuard({ apiKey, passcode, given, needPasscode: PASSCODE_ON });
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

  const sized = claudeGuard({ apiKey, passcode, given, base64, needPasscode: PASSCODE_ON });
  if (sized) return json({ error: sized.error }, sized.status);
  if (!PASSCODE_ON && !claudeReads.take(who)) {
    console.warn("[read] refused reason=limit");
    return json({ error: "too_many_reads" }, 429);
  }

  const concepts = builtInConcepts();
  const started = Date.now();
  let report: ClaudeReport | undefined;
  try {
    const raw = await askClaude({
      prompt: scanPrompt(concepts),
      image: { mediaType, base64 },
      apiKey: apiKey as string,
      model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
      report: (r) => {
        report = r;
      },
    });
    const scan = normalizeScan(raw, concepts.map((c) => c.id));
    console.log(claudeLogLine("read", { ok: true, kind: scan.kind, ms: Date.now() - started, chars: base64.length, report }));
    return json(scan);
  } catch (e) {
    // The phone is told which kind of failure this was, so it can say what to do next. The log keeps the exact cause.
    const { detail, why, requestId } = e instanceof ClaudeError ? e : { detail: "unknown", why: undefined, requestId: undefined };
    console.warn(claudeLogLine("read", { ok: false, detail, why, requestId, ms: Date.now() - started, chars: base64.length, report }));
    return json({ error: claudeFailure(detail) }, 502);
  }
}
