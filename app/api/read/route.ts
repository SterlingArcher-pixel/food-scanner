import { claudeReads, clientKey, passcodeAttempts } from "@/lib/attempts";
import { askClaude, ClaudeError, claudeFailure, claudeLogLine, DEFAULT_MODEL, normalizeScan, scanPrompt, secondPrompt, type ClaudeReport } from "@/lib/claude";
import { claudeGuard } from "@/lib/claude-guard";
import { json } from "@/lib/http";
import { PASSCODE_ON } from "@/lib/limits";
import { builtInConcepts } from "@/lib/rules/engine";

type Photo = { mediaType: string; base64: string };

/** One photo from the request, or null when it isn't one. */
function photoIn(v: unknown): Photo | null {
  const p = v && typeof v === "object" ? (v as { base64?: unknown; mediaType?: unknown }) : {};
  const base64 = typeof p.base64 === "string" ? p.base64 : "";
  const mediaType = typeof p.mediaType === "string" ? p.mediaType : "";
  return base64 && /^image\/(jpeg|png|webp|gif)$/.test(mediaType) ? { mediaType, base64 } : null;
}

/**
 * Read a photo of a label, a menu or a plate of food, or two photos of one plate. They go to Claude and are not
 * stored. No profile data is sent or accepted. Each read leaves one log line saying how it went and how long it took,
 * with nothing from the photos.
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

  let body: { base64?: unknown; mediaType?: unknown; second?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_request" }, 400);
  }
  // A second photo of the same plate comes with the first, and both are read in one call.
  const first = photoIn(body);
  if (!first) return json({ error: "bad_request" }, 400);
  const second = "second" in body ? photoIn(body.second) : undefined;
  if (second === null) return json({ error: "bad_request" }, 400);
  const photos = second ? [first, second] : [first];

  const base64 = photos.map((p) => p.base64).join("");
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
      prompt: photos.length > 1 ? secondPrompt(concepts) : scanPrompt(concepts),
      images: photos,
      apiKey: apiKey as string,
      model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
      report: (r) => {
        report = r;
      },
    });
    const scan = normalizeScan(raw, concepts.map((c) => c.id));
    console.log(claudeLogLine("read", { ok: true, kind: scan.kind, photos: photos.length, ms: Date.now() - started, chars: base64.length, report }));
    return json(scan);
  } catch (e) {
    // The phone is told which kind of failure this was, so it can say what to do next. The log keeps the exact cause.
    const { detail, why, requestId } = e instanceof ClaudeError ? e : { detail: "unknown", why: undefined, requestId: undefined };
    console.warn(claudeLogLine("read", { ok: false, detail, why, requestId, photos: photos.length, ms: Date.now() - started, chars: base64.length, report }));
    return json({ error: claudeFailure(detail) }, 502);
  }
}
