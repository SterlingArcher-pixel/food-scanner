import { expect, test } from "vitest";
import { askClaude, ClaudeError, claudeFailure, claudeLogLine, CLAUDE_LIMIT_MS, type ClaudeReport } from "@/lib/claude";

const ask = (fetchImpl: typeof fetch, extra: { limitMs?: number; report?: (r: ClaudeReport) => void } = {}) =>
  askClaude({ prompt: "p", apiKey: "k", model: "m", fetchImpl, ...extra });
const detailOf = async (run: Promise<unknown>) => {
  try {
    await run;
  } catch (e) {
    return e instanceof ClaudeError ? e.detail : "not a ClaudeError";
  }
  return "no error";
};
const reply = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

test("the server waits a minute for Claude at most", () => {
  expect(CLAUDE_LIMIT_MS).toBe(60_000);
});

test("a Claude call that doesn't answer in time is stopped, and reported as a timeout rather than a network fault", async () => {
  let aborted = false;
  // What fetch does with a signal: it rejects when the signal fires, and not before.
  const stuck = ((_url: string, init: { signal: AbortSignal }) =>
    new Promise((_, reject) => {
      init.signal.addEventListener("abort", () => {
        aborted = true;
        reject(init.signal.reason);
      });
    })) as unknown as typeof fetch;
  expect(await detailOf(ask(stuck, { limitMs: 20 }))).toBe("timeout");
  expect(aborted).toBe(true);
});

test("each way a Claude call can fail keeps its own cause", async () => {
  const offline = (async () => {
    throw new TypeError("fetch failed");
  }) as unknown as typeof fetch;
  expect(await detailOf(ask(offline))).toBe("network");
  expect(await detailOf(ask(reply({ type: "error" }, 401)))).toBe("status 401");
  expect(await detailOf(ask(reply({ type: "error" }, 529)))).toBe("status 529");
  expect(await detailOf(ask((async () => new Response("<html>", { status: 200 })) as unknown as typeof fetch))).toBe("unreadable");
  expect(await detailOf(ask(reply({ content: [{ type: "text", text: "I can't read that." }], stop_reason: "end_turn" })))).toBe("no json");
});

test("an answer that ran out of room before it finished is told apart from one that was never JSON", async () => {
  const cut = reply({ content: [{ type: "thinking", thinking: "" }, { type: "text", text: '{"kind":"menu","items":[{"name":"Sou' }], stop_reason: "max_tokens" });
  expect(await detailOf(ask(cut))).toBe("cut off");
});

test("a finished call reports how it ended, how much it read and wrote, and whether the model thought first", async () => {
  const seen: ClaudeReport[] = [];
  const body = {
    content: [{ type: "thinking", thinking: "" }, { type: "text", text: '{"kind":"none"}' }],
    stop_reason: "end_turn",
    usage: { input_tokens: 3912, output_tokens: 215 },
  };
  expect(await ask(reply(body), { report: (r) => seen.push(r) })).toEqual({ kind: "none" });
  expect(seen).toEqual([{ stop: "end_turn", inputTokens: 3912, outputTokens: 215, thought: true }]);
});

test("the report is made even when the answer can't be used, and missing fields don't break it", async () => {
  const seen: ClaudeReport[] = [];
  expect(await detailOf(ask(reply({ content: [{ type: "text", text: "no" }] }), { report: (r) => seen.push(r) }))).toBe("no json");
  expect(seen).toEqual([{ stop: "", inputTokens: 0, outputTokens: 0, thought: false }]);
});

test("a failure is sorted by what the person can do about it", () => {
  expect(claudeFailure("timeout")).toBe("claude_timeout");
  // Worth trying again shortly: the connection, a rate limit, or Anthropic's own trouble.
  for (const d of ["network", "status 408", "status 409", "status 429", "status 500", "status 504", "status 529"]) expect(claudeFailure(d), d).toBe("claude_busy");
  // Trying again won't help: the key, billing, permissions, the model name or the request itself.
  for (const d of ["status 400", "status 401", "status 402", "status 403", "status 404", "status 413"]) expect(claudeFailure(d), d).toBe("claude_setup");
  for (const d of ["unreadable", "no json", "cut off", "anything else"]) expect(claudeFailure(d), d).toBe("claude_reply");
});

test("the server's log line for a read says how it went and how long it took", () => {
  expect(
    claudeLogLine("read", { ok: true, kind: "meal", ms: 8423.6, chars: 412345, report: { stop: "end_turn", inputTokens: 3912, outputTokens: 215, thought: true } }),
  ).toBe("[read] ok kind=meal ms=8424 chars=412345 stop=end_turn in=3912 out=215 thought=yes");
  expect(claudeLogLine("read", { ok: false, detail: "status 401", ms: 312, chars: 412345 })).toBe(
    "[read] failed reason=claude_setup detail=status_401 ms=312 chars=412345",
  );
  // An answer that ran out of room is the case where the model's own numbers matter most.
  expect(
    claudeLogLine("read", { ok: false, detail: "cut off", ms: 41000, chars: 500000, report: { stop: "max_tokens", inputTokens: 3900, outputTokens: 4000, thought: true } }),
  ).toBe("[read] failed reason=claude_reply detail=cut_off ms=41000 chars=500000 stop=max_tokens in=3900 out=4000 thought=yes");
  expect(claudeLogLine("infer", { ok: false, detail: "timeout", ms: 60003 })).toBe("[infer] failed reason=claude_timeout detail=timeout ms=60003");
  expect(claudeLogLine("infer", { ok: true, kind: "infer", ms: 5200, report: { stop: "end_turn", inputTokens: 900, outputTokens: 310, thought: false } })).toBe(
    "[infer] ok kind=infer ms=5200 stop=end_turn in=900 out=310 thought=no",
  );
});

test("the log line can't carry anything a person typed or photographed", () => {
  // Every value is a number or a short word from a fixed set. Anything else is cut down to 20 letters, digits and underscores.
  const line = claudeLogLine("read", {
    ok: true,
    kind: "Tuna sashimi, ponzu & scallion",
    ms: 10,
    chars: 5,
    report: { stop: "end_turn\nBrand: Acme Granola", inputTokens: 1, outputTokens: 2, thought: false },
  });
  expect(line).toBe("[read] ok kind=other ms=10 chars=5 stop=end_turn_Brand_Acme_ in=1 out=2 thought=no");
  expect(line).not.toMatch(/sashimi|Granola|\n/);
  expect(claudeLogLine("read", { ok: false, detail: "status 500 <secret body>", ms: 1, chars: 1 })).toBe(
    "[read] failed reason=claude_reply detail=status_500_secret_bo ms=1 chars=1",
  );
  // Counts that aren't whole numbers can't smuggle text in either.
  expect(claudeLogLine("read", { ok: false, detail: "network", ms: Number.NaN, chars: -4.2 })).toBe("[read] failed reason=claude_busy detail=network ms=0 chars=0");
});
