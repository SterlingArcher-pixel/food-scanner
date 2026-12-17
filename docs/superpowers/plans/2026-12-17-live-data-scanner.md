# Live-Data Food Scanner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A phone web app that scans a barcode or label, shows the demo's medication and food-safety flags, and adds possible recall matches and CDC outbreak notices from the official sources.

**Architecture:** One Next.js app. Pure TypeScript libraries hold the rule engine, the product, recall and outbreak parsers, and the matchers; thin server routes fetch the outside services and hand the responses to those libraries; client components evaluate rules in the browser so the profile never leaves the phone.

**Tech Stack:** Next.js 16 (App Router, TypeScript, Node.js runtime), React 19, Vitest, `barcode-detector` as the camera fallback, the Claude Messages API over `fetch`. No database.

**Spec:** `docs/superpowers/specs/2026-12-17-live-data-scanner-design.md`

## Global Constraints

- Never output "safe" or "not recalled". Best outcomes: "No flags found" and "No match found in FDA or USDA lists as of [time]".
- A source that can't be reached or read says "Couldn't check [source] right now", never "nothing found".
- Every recall hit is labelled "Possible recall match" and followed by "Compare the lot code on your package with the notice."
- The profile (medications, care-team list) stays in the browser. No route receives it. Claude prompts carry the built-in ingredient vocabulary only.
- Claude only reads text and names likely ingredients. Flagging comes from the fixed rule list.
- The rule engine's behavior matches the demo. No rule text, source or level changes in this plan.
- Cache: product lookups 24 hours, recalls 1 hour, CDC page 24 hours.
- Environment variables: `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` (default `claude-haiku-5-5`), `SCAN_PASSCODE`, `OPENFDA_API_KEY` (optional). Photo features are off unless both `ANTHROPIC_API_KEY` and `SCAN_PASSCODE` are set.
- Read the matching page in `node_modules/next/dist/docs/` before writing any Next.js route or component code.
- File names use hyphens or spaces, never underscores.
- Nothing is created in the owner's Vercel account without his OK in chat. Secrets are added by him, never typed or printed by the builder.

## Review Focus

1. **A source is down, blocked or unreadable** (USDA often refuses cloud servers; FDA rate-limits; CDC changes its page). The strip must say it couldn't check. Tests: Task 4 `recallHeadline`, Task 5 `outbreakHeadline`.
2. **Barcode variants**: spaces, hyphens, 12 versus 13 digits, letters. Normalize or reject with a clear message. Tests: Task 3.
3. **Product found with no ingredients.** Must never read as "No flags found". Tests: Task 7 `resultState`.
4. **A store brand matching another product's recall.** Brand alone isn't a match when the product has distinctive words. Tests: Task 4.
5. **A phone photo too big for the server** (4.5 MB request limit). The browser downsizes first and the server refuses oversize bodies with a clear message. Tests: Task 6.

---

### Task 1: Scaffold and test harness

**Files:**
- Create: the Next.js app at the repo root (`app/`, `package.json`, `tsconfig.json`, `next.config.ts`), `vitest.config.ts`, `tests/smoke.test.ts`, `.env.example`, `README.md`

**Interfaces:**
- Produces: `npm test` (Vitest, `tests/**/*.test.ts`, `@/` alias to the repo root), `npm run build`

- [ ] **Step 1:** Scaffold with `npx create-next-app@latest` (TypeScript, App Router, no Tailwind, no `src/` directory, import alias `@/*`) into the existing folder without disturbing `docs/`. Pin the exact versions it resolves.
- [ ] **Step 2:** Add Vitest with a Node environment and the `@/` alias. Write `tests/smoke.test.ts` asserting `1 + 1 === 2`.
- [ ] **Step 3:** Run `npm test`. Expected: 1 passed.
- [ ] **Step 4:** Write `.env.example` with the four variables from Global Constraints and a `README.md` covering setup, the variables and what each feature needs.
- [ ] **Step 5:** Run `npm run build`. Expected: build succeeds.
- [ ] **Step 6:** Commit.

### Task 2: Rule engine port

**Files:**
- Create: `lib/rules/types.ts`, `lib/rules/data.ts`, `lib/rules/engine.ts`
- Test: `tests/engine.test.ts`
- Source to port: the `<script>` in `/home/claude/food scanner demo/index.html` (data blocks and engine functions; leave the page code behind)

**Interfaces:**
- Produces (`lib/rules/types.ts`): `MedId = "tac"|"cyc"|"sir"|"tnf"|"oth"`, `Mode = "product"|"menu"`, `Level = "avoid"|"check"|"ask"`, `Evidence = "label"|"name"|"menu"|"typical"|"ai"`, `Source`, `Rule`, `Profile {meds: MedId[]; team: string}`, `Hint {concept: string; why: string}`, `Item {name: string; text: string; hints?: Hint[]}`, `Flag`, `ItemResult {name; text; flags: Flag[]; notes: string[]; statements: string[]; verdict: "avoid"|"check"|"none"}`
- Produces (`lib/rules/data.ts`): `SRC`, `MEDS`, `RULES`, `INFER`, `SAMPLES`, `EVIDENCE`
- Produces (`lib/rules/engine.ts`): `norm(s: string): string`, `parseTeam(t: string): string[]`, `activeRules(p: Profile): Rule[]`, `parseMenu(t: string): Item[]`, `labelStatements(t: string): Record<string, true>`, `checkItem(item: Item, rules: Rule[], p: Profile, mode: Mode): ItemResult`, `builtInConcepts(): {id: string; ai: string}[]` (every built-in rule, not filtered by profile)

- [ ] **Step 1: Write the failing tests** in `tests/engine.test.ts`, with `const tac = {meds:["tac"], team:"kombucha"}` and `run(item, prof = tac, mode = "product")` calling `checkItem(item, activeRules(prof), prof, mode)`:

```ts
test("juice blend: grapefruit and pomegranate confirmed from the label", () => {
  const r = run({name:"Sunrise Citrus Blend juice", text:"Filtered water, orange juice concentrate, grapefruit juice concentrate, pomegranate juice concentrate. Pasteurized."});
  expect(r.verdict).toBe("avoid");
  expect(r.flags.map(f => f.rule.id)).toEqual(["grapefruit","pomegranate"]);
  expect(r.flags[0].evidence).toBe("label");
  expect(r.flags[0].matched).toBe("grapefruit juice concentrate");
  expect(r.statements).toEqual(["Pasteurized"]);
});
test("TNF profile: no medication flags, Listeria note on deli meat", () => {
  const tnf = {meds:["tnf"], team:""};
  expect(run({name:"Sunrise Citrus Blend juice", text:"grapefruit juice"}, tnf).verdict).toBe("none");
  const f = run({name:"Oven Roasted Deli Turkey slices", text:"Turkey breast. Fully cooked. Keep refrigerated."}, tnf).flags[0];
  expect(f.rule.id).toBe("deli_meat"); expect(f.level).toBe("check");
  expect(f.extra).toContain("Listeria"); expect(f.labelNote).toContain("Fully cooked");
});
test("word boundaries and negation", () => {
  const m = (line: string) => run(parseMenu(line)[0], tac, "menu").flags.map(f => f.rule.id);
  expect(m("Roasted Brussels Sprouts - bacon")).toEqual([]);
  expect(m("Garden Salad - no sprouts, grapefruit-free vinaigrette")).toEqual([]);
  expect(m("Sprouted Wheat Toast")).toEqual([]);
  expect(m("Watermelon Feta Salad")).toEqual(["melon"]);
});
test("label statements change the reading", () => {
  expect(run({name:"Canned Smoked Trout", text:"Trout, salt. Refrigerate after opening."}).flags[0].level).toBe("check");
  expect(run({name:"Country Pate", text:"Pork liver. Keep refrigerated."}).flags[0].level).toBe("avoid");
  const dough = run({name:"Spoonable Cookie Dough", text:"Heat-treated flour, sugar. Safe to eat raw."});
  expect(dough.flags).toEqual([]); expect(dough.notes).toHaveLength(1);
});
test("menu guesses show as Ask", () => {
  const m = (line: string) => run(parseMenu(line)[0], tac, "menu").flags.map(f => [f.rule.id, f.level, f.evidence]);
  expect(m("Paloma - tequila, lime, soda")).toEqual([["grapefruit","ask","typical"]]);
  expect(m("Fried Oysters")).toEqual([]);
  expect(m("Oysters - half dozen")).toEqual([["raw_fish","ask","typical"]]);
});
test("supplements", () => {
  const r = run({name:"Sleep Tea", text:"Chamomile flowers, valerian root, St John\u2019s Wort."}, {meds:["sir"], team:""});
  expect(r.flags.map(f => f.rule.id)).toEqual(["sjw","herbal"]);
  expect(r.flags[0].sources.map(s => s.short)).toEqual(["Texas Children's transplant sheet"]);
});
test("care-team terms and AI hints", () => {
  expect(run({name:"Ginger Kombucha", text:"Kombucha culture"}).flags.some(f => f.rule.id === "team:kombucha")).toBe(true);
  const hinted = run({name:"Mystery Dish", text:"", hints:[{concept:"raw_egg", why:"x"},{concept:"bogus", why:"y"}]}, tac, "menu");
  expect(hinted.flags.map(f => [f.rule.id, f.evidence])).toEqual([["raw_egg","ai"]]);
});
test("builtInConcepts ignores the profile", () => {
  expect(builtInConcepts().map(c => c.id)).toContain("grapefruit");
  expect(builtInConcepts().some(c => c.id.startsWith("team:"))).toBe(false);
});
```

- [ ] **Step 2:** Run `npm test -- engine`. Expected: FAIL, module not found.
- [ ] **Step 3:** Port the data and the engine functions with types. Keep every rule string, term list, source and regular expression identical to the demo.
- [ ] **Step 4:** Run `npm test -- engine`. Expected: all pass.
- [ ] **Step 5:** Commit.

### Task 3: Product lookup

**Files:**
- Create: `lib/product.ts`, `app/api/product/[code]/route.ts`
- Test: `tests/product.test.ts`

**Interfaces:**
- Produces: `normalizeCode(raw: string): string | null` (digits only after stripping spaces and hyphens; valid lengths 8, 12, 13, 14), `candidateCodes(code: string): string[]`, `ProductInfo {status: "found"|"no_ingredients"|"not_found"; code: string; name: string; brand: string; ingredients: string; url: string}`, `parseOffProduct(code: string, json: unknown): ProductInfo`
- Route: `GET /api/product/[code]` returns `ProductInfo`; `400 {error:"bad_code"}`; `502 {error:"unreachable"}`

- [ ] **Step 1: Write the failing tests:**

```ts
expect(normalizeCode("0 28400-09089 6")).toBe("028400090896");
expect(normalizeCode("12345")).toBeNull();
expect(normalizeCode("02840009089X")).toBeNull();
expect(candidateCodes("028400090896")).toEqual(["028400090896","0028400090896"]);
expect(candidateCodes("0028400090896")).toEqual(["0028400090896"]);
const found = parseOffProduct("028400090896", {product:{product_name:"Cool Ranch Tortilla Chips", brands:"Doritos, Frito-Lay", ingredients_text:"Ma\u00efs", ingredients_text_en:"Corn, vegetable oil, salt"}});
expect(found).toEqual({status:"found", code:"028400090896", name:"Cool Ranch Tortilla Chips", brand:"Doritos", ingredients:"Corn, vegetable oil, salt", url:"https://world.openfoodfacts.org/product/028400090896"});
expect(parseOffProduct("1", {product:{product_name:"Mystery Bar", brands:"Acme"}}).status).toBe("no_ingredients");
expect(parseOffProduct("1", {status:"failure"}).status).toBe("not_found");
expect(parseOffProduct("1", null).status).toBe("not_found");
```

- [ ] **Step 2:** Run `npm test -- product`. Expected: FAIL.
- [ ] **Step 3:** Implement `lib/product.ts`. Brand is the first comma-separated entry of `brands`. Prefer `ingredients_text_en`, then `ingredients_text`.
- [ ] **Step 4:** Run `npm test -- product`. Expected: pass.
- [ ] **Step 5:** Write the route. Fetch `https://world.openfoodfacts.org/api/v3/product/{code}?fields=product_name,brands,ingredients_text,ingredients_text_en` for each candidate code until one is found, with header `User-Agent: food-scanner/0.1 (personal project)`, a 24-hour cache and an 8-second timeout. HTTP 404 counts as not found; any other failure is `502`.
- [ ] **Step 6:** Run `npm run build`. Expected: succeeds. Commit.

### Task 4: Recalls

**Files:**
- Create: `lib/recalls/match.ts`, `lib/recalls/fda.ts`, `lib/recalls/fsis.ts`, `lib/recalls/headline.ts`, `app/api/recalls/route.ts`
- Test: `tests/recalls.test.ts`, `tests/fixtures/fda-enforcement.json`, `tests/fixtures/fsis-recalls.json`

**Interfaces:**
- Produces: `distinctiveWords(s: string): string[]`, `isPossibleMatch(product: {brand: string; name: string}, recallText: string): boolean`, `RecallHit {source: "FDA"|"USDA"; title: string; reason: string; date: string; classification: string; number: string; url: string}`, `SourceResult = {source: "FDA"|"USDA"; status: "ok"; hits: RecallHit[]} | {source: "FDA"|"USDA"; status: "error"}`
- Produces: `buildFdaUrl(product, apiKey?: string): string`, `parseFda(json: unknown, product): RecallHit[]`, `buildFsisUrl(product): string`, `parseFsis(json: unknown, product): RecallHit[]`
- Produces: `recallHeadline(results: SourceResult[], time: string): {kind: "match"|"none"|"partial"|"error"; text: string}`
- Route: `GET /api/recalls?brand=&name=` returns `{checkedAt: string; results: SourceResult[]}`; `400` when both are empty

- [ ] **Step 1: Write the failing tests:**

```ts
expect(isPossibleMatch({brand:"Boar's Head", name:"Strassburger Liverwurst"}, "Boar\u2019s Head Strassburger Brand Liverwurst 3.5 lb")).toBe(true);
expect(isPossibleMatch({brand:"Great Value", name:"Organic Cinnamon Applesauce"}, "Great Value frozen cooked shrimp 2 lb bag")).toBe(false);
expect(isPossibleMatch({brand:"", name:"Enoki Mushrooms"}, "Enoki mushrooms 200g")).toBe(true);
expect(isPossibleMatch({brand:"", name:"Mushrooms"}, "Enoki mushrooms 200g")).toBe(false);
expect(isPossibleMatch({brand:"Doritos", name:"Doritos"}, "Doritos Nacho Cheese 9.25 oz")).toBe(true);
expect(distinctiveWords("Original Family Size 12 oz Organic")).toEqual([]);
// FDA
expect(buildFdaUrl({brand:"Boar's Head", name:"Liverwurst"}, "KEY")).toContain("api_key=KEY");
expect(decodeURIComponent(buildFdaUrl({brand:"Boar's Head", name:"Liverwurst"}))).toContain('status:"Ongoing"');
const fda = parseFda(fixtureFda, {brand:"Acme", name:"Peanut Butter Cups"});
expect(fda).toHaveLength(1);                       // the Terminated record and the other brand are dropped
expect(fda[0]).toMatchObject({source:"FDA", date:"2026-11-05", classification:"Class I", number:"F-0123-2027"});
expect(parseFda({error:{code:"NOT_FOUND"}}, {brand:"Acme", name:"x"})).toEqual([]);
// USDA
const usda = parseFsis(fixtureFsis, {brand:"Acme", name:"Chicken Nuggets"});
expect(usda).toHaveLength(1);                      // the archived record is dropped
expect(usda[0].reason).not.toContain("<");
// Wording
const ok0 = {source:"FDA", status:"ok", hits:[]} as const, err = {source:"USDA", status:"error"} as const;
expect(recallHeadline([ok0, {source:"USDA", status:"ok", hits:[]}], "3:10 PM").text).toBe("No match found in FDA or USDA lists as of 3:10 PM");
expect(recallHeadline([ok0, err], "3:10 PM")).toEqual({kind:"partial", text:"No match found in the FDA list as of 3:10 PM. Couldn't check USDA right now."});
expect(recallHeadline([{source:"FDA", status:"error"}, err], "3:10 PM").text).toBe("Couldn't check FDA or USDA right now.");
expect(recallHeadline([{source:"FDA", status:"ok", hits:[fda[0]]}, err], "3:10 PM").kind).toBe("match");
```

Fixtures follow the documented field names. FDA: `results[]` with `status`, `classification`, `product_description`, `recalling_firm`, `reason_for_recall`, `recall_number`, `recall_initiation_date`, `report_date` (`YYYYMMDD`). USDA: an array with `field_title`, `field_product_items`, `field_summary` (HTML), `field_recall_reason`, `field_recall_classification`, `field_recall_number`, `field_recall_date`, `field_active_notice` (`"True"`/`"False"`), `field_archive_recall`, `field_recall_type`.

- [ ] **Step 2:** Run `npm test -- recalls`. Expected: FAIL.
- [ ] **Step 3:** Implement the matcher. Words are lowercased, apostrophes removed, three letters or more, minus a stop list (sizes and units, "original", "classic", "organic", "natural", "fresh", "new", "premium", "style", "flavor", "brand", "family", "size", "pack", articles and conjunctions). With a brand: every brand word must appear, plus one non-brand product word when the product has any. Without a brand: two product words.
- [ ] **Step 4:** Implement the two parsers and URL builders. FDA endpoint `https://api.fda.gov/food/enforcement.json`, `search=status:"Ongoing" AND (product_description:"<brand or name>" OR recalling_firm:"<brand>")`, `limit=50`, `sort=report_date:desc`; link every hit to `https://www.fda.gov/safety/recalls-market-withdrawals-safety-alerts`. USDA endpoint `https://www.fsis.usda.gov/fsis/api/recall/v/1` with `field_archive_recall=0` and `field_product_items_value=<brand or first distinctive word>`; link to `https://www.fsis.usda.gov/recalls`. At most three hits per source, newest first.
- [ ] **Step 5:** Implement `recallHeadline` with the exact strings in the tests.
- [ ] **Step 6:** Run `npm test -- recalls`. Expected: pass.
- [ ] **Step 7:** Write the route: both sources in parallel, each with an 8-second timeout and a 1-hour cache, each failing independently into `status:"error"`. FDA's HTTP 404 means zero hits, not an error.
- [ ] **Step 8:** Run `npm run build`. Commit.

### Task 5: CDC outbreak notices

**Files:**
- Create: `lib/outbreaks.ts`, `app/api/outbreaks/route.ts`
- Test: `tests/outbreaks.test.ts`

**Interfaces:**
- Produces: `Notice {title: string; foods: string[]; url: string}`, `parseCdcNotices(html: string, now: Date): Notice[]`, `matchNotices(notices: Notice[], text: string): Notice[]`, `outbreakHeadline(status: "ok"|"error", parsed: number, matched: number, time: string): string`
- Route: `GET /api/outbreaks` returns `{checkedAt: string; status: "ok"|"error"; notices: Notice[]; pageUrl: string}`

- [ ] **Step 1: Write the failing tests:**

```ts
const now = new Date("2026-12-17T12:00:00Z");
const html = `<h2>Outbreak notices</h2><ul>
 <li><a href="/salmonella/outbreaks/cucumbers-11-26/index.html">Salmonella Outbreak Linked to Cucumbers</a></li>
 <li><a href="https://www.cdc.gov/listeria/outbreaks/delimeats-10-26/index.html"><span>Listeria Outbreak Linked to Meats Sliced at Delis</span></a></li>
 <li><a href="/about/index.html">About outbreaks</a></li></ul>
<h2>Selected outbreak notices since 2006</h2>
<table><tr><td><a href="/salmonella/outbreaks/onions-10-21/index.html">Salmonella Outbreak Linked to Onions</a></td></tr></table>`;
const n = parseCdcNotices(html, now);
expect(n.map(x => x.title)).toEqual(["Salmonella Outbreak Linked to Cucumbers","Listeria Outbreak Linked to Meats Sliced at Delis"]);
expect(n[0]).toEqual({title:"Salmonella Outbreak Linked to Cucumbers", foods:["cucumber"], url:"https://www.cdc.gov/salmonella/outbreaks/cucumbers-11-26/index.html"});
expect(n[1].foods).toEqual(["meat"]);
expect(parseCdcNotices(`<a href="/x-10-21/index.html">Salmonella Outbreak Linked to Onions</a>`, now)).toEqual([]);   // older than 12 months
expect(parseCdcNotices(`<a href="/y">Food Safety Alert: Peaches, Nectarines, and Plums</a>`, now)[0].foods).toEqual(["peach","nectarine","plum"]);
expect(parseCdcNotices("<html><body>redesigned</body></html>", now)).toEqual([]);
expect(matchNotices(n, "Mini cucumbers, vinegar, salt").map(x => x.foods[0])).toEqual(["cucumber"]);
expect(matchNotices(n, "Tomatoes, basil")).toEqual([]);
expect(outbreakHeadline("ok", 2, 0, "3:10 PM")).toBe("No current CDC notice names a food in this item, as of 3:10 PM");
expect(outbreakHeadline("ok", 0, 0, "3:10 PM")).toBe("No notices could be read from CDC's page. Check it yourself.");
expect(outbreakHeadline("error", 0, 0, "3:10 PM")).toBe("Couldn't check CDC right now.");
```

- [ ] **Step 2:** Run `npm test -- outbreaks`. Expected: FAIL.
- [ ] **Step 3:** Implement. Stop parsing at the first heading that contains "since 2006" or "past". Accept link text of the form "<germ> Outbreak(s) Linked to <foods>" or "<Food Safety Alert|Investigation Notice|Outbreak Notice|Outbreak Advisory>: <foods>". Foods: split on commas, "and" and "&"; cut each at "sliced", "served", "sold", "from", "at", "in"; lowercase; singular; drop "food", "product", "unknown" and "source". Drop a notice whose URL carries an `-MM-YY` date more than 12 months before `now`. Matching is whole-word and plural-tolerant on normalized text.
- [ ] **Step 4:** Run `npm test -- outbreaks`. Expected: pass.
- [ ] **Step 5:** Write the route against `https://www.cdc.gov/foodborne-outbreaks/active-investigations/index.html` with a 24-hour cache and 8-second timeout. A fetch failure returns `status:"error"`.
- [ ] **Step 6:** Run `npm run build`. Commit.

### Task 6: Claude routes

**Files:**
- Create: `lib/claude.ts`, `lib/passcode.ts`, `lib/image.ts`, `app/api/read/route.ts`, `app/api/infer/route.ts`, `app/api/status/route.ts`
- Test: `tests/claude.test.ts`

**Interfaces:**
- Consumes: `builtInConcepts()` from Task 2
- Produces: `extractJson(text: string): unknown | null`, `scanPrompt(concepts): string`, `inferPrompt(concepts, dishes: {name: string; text: string}[]): string`, `ScanResult = {kind: "product"; name: string; brand: string; ingredients: string; notes: string} | {kind: "menu"; items: {name: string; text: string; likely: Hint[]}[]} | {kind: "none"}`, `normalizeScan(json: unknown, conceptIds: string[]): ScanResult`, `askClaude(opts: {prompt: string; image?: {mediaType: string; base64: string}; apiKey: string; model: string; fetchImpl?: typeof fetch}): Promise<unknown>` (throws `ClaudeError`)
- Produces: `passcodeOk(given: string | null, expected: string | undefined): boolean`, `fitWithin(w: number, h: number, max: number): {w: number; h: number}`, `MAX_BASE64_CHARS = 4_000_000`, `resizeToJpeg(file: File): Promise<{mediaType: string; base64: string}>` (browser only, 1600 px longest side, quality 0.8)
- Routes: `GET /api/status` returns `{photo: boolean}`; `POST /api/read` body `{mediaType, base64}`, header `x-scan-passcode`, returns `ScanResult`; `POST /api/infer` body `{dishes}`, returns `{items: {line: number; likely: Hint[]}[]}`. Errors: `401 {error:"passcode"}`, `503 {error:"not_configured"}`, `413 {error:"too_large"}`, `502 {error:"claude"}`

- [ ] **Step 1: Write the failing tests:**

```ts
expect(extractJson('{"a":1}')).toEqual({a:1});
expect(extractJson('```json\n{"a":1}\n```')).toEqual({a:1});
expect(extractJson('Here it is: {"a":1} Thanks.')).toEqual({a:1});
expect(extractJson("no json here")).toBeNull();
expect(passcodeOk("abc","abc")).toBe(true);
expect(passcodeOk("abd","abc")).toBe(false);
expect(passcodeOk(null,"abc")).toBe(false);
expect(passcodeOk("abc",undefined)).toBe(false);
expect(fitWithin(4032,3024,1600)).toEqual({w:1600,h:1200});
expect(fitWithin(800,600,1600)).toEqual({w:800,h:600});
const ids = ["raw_egg","grapefruit"];
expect(normalizeScan({kind:"product", name:" Doritos Cool Ranch ", brand:"Doritos", ingredients:"Corn", notes:""}, ids)).toEqual({kind:"product", name:"Doritos Cool Ranch", brand:"Doritos", ingredients:"Corn", notes:""});
expect(normalizeScan({kind:"menu", items:[{name:"Caesar", text:"", likely:[{concept:"raw_egg", why:"dressing"},{concept:"made_up", why:"x"}]}]}, ids)).toEqual({kind:"menu", items:[{name:"Caesar", text:"", likely:[{concept:"raw_egg", why:"dressing"}]}]});
expect(normalizeScan("garbage", ids)).toEqual({kind:"none"});
const p = scanPrompt([{id:"raw_egg", ai:"raw or undercooked egg"}]);
expect(p).toContain("raw_egg"); expect(p).toContain("Copy only what is printed");
// askClaude with an injected fetch
const calls: any[] = [];
const fake = async (url: any, init: any) => { calls.push([url, init]); return new Response(JSON.stringify({content:[{type:"text", text:'{"kind":"none"}'}]}), {status:200}); };
expect(await askClaude({prompt:"p", image:{mediaType:"image/jpeg", base64:"AAAA"}, apiKey:"k", model:"m", fetchImpl: fake as any})).toEqual({kind:"none"});
expect(calls[0][0]).toBe("https://api.anthropic.com/v1/messages");
expect(calls[0][1].headers["x-api-key"]).toBe("k");
expect(JSON.parse(calls[0][1].body).messages[0].content[0].type).toBe("image");
await expect(askClaude({prompt:"p", apiKey:"k", model:"m", fetchImpl: (async () => new Response("no", {status:500})) as any})).rejects.toThrow("claude");
```

- [ ] **Step 2:** Run `npm test -- claude`. Expected: FAIL.
- [ ] **Step 3:** Implement. Check the current Messages API request shape and headers against Anthropic's documentation before writing `askClaude`. The scan prompt is the demo's scan prompt plus a `"brand"` field on products. `passcodeOk` compares in constant time.
- [ ] **Step 4:** Run `npm test -- claude`. Expected: pass.
- [ ] **Step 5:** Write the three routes. Order of checks in the POST routes: configured, passcode, body size, then Claude.
- [ ] **Step 6:** Run `npm run build`. Commit.

### Task 7: Screen, part one: profile, typed input, flags

**Files:**
- Create: `lib/result-state.ts`, `lib/storage.ts`, `components/Scanner.tsx`, `components/ProfilePanel.tsx`, `components/ScanPanel.tsx`, `components/Results.tsx`, `components/FlagCard.tsx`, `components/RulesTable.tsx`
- Modify: `app/page.tsx`, `app/layout.tsx`, `app/globals.css` (port the demo's styles and both themes)
- Test: `tests/result-state.test.ts`

**Interfaces:**
- Consumes: everything Task 2 produces
- Produces: `resultState(mode: Mode, name: string, text: string, flagCount: number): "empty"|"needs_ingredients"|"flags"|"no_flags"`, `loadProfile(): Profile`, `saveProfile(p: Profile): void`, `loadPasscode(): string`, `savePasscode(s: string): void` (all tolerate missing or throwing storage)

- [ ] **Step 1: Write the failing test:**

```ts
expect(resultState("product", "", "", 0)).toBe("empty");
expect(resultState("product", "Mystery Bar", "", 0)).toBe("needs_ingredients");
expect(resultState("product", "Deli Turkey", "", 1)).toBe("flags");
expect(resultState("product", "Granola", "Oats, honey", 0)).toBe("no_flags");
expect(resultState("menu", "", "", 0)).toBe("empty");
```

- [ ] **Step 2:** Run `npm test -- result-state`. Expected: FAIL. Implement. Expected: pass.
- [ ] **Step 3:** Build the screen as client components that mirror the demo: header and notice, profile panel (starts empty in the app, no example profile), scan panel with the Product and Menu modes and the made-up samples, results with sticker-style flags, the rules table and the sources list. `needs_ingredients` renders "No ingredients on file yet. Add them or photograph the label." and no verdict pill.
- [ ] **Step 4:** Run `npm run build`, start the server, and confirm with one scripted page load that picking the "Citrus juice blend" sample with Tacrolimus ticked renders two Avoid flags. Commit.

### Task 8: Screen, part two: barcode, recalls, notices, photos

**Files:**
- Create: `components/BarcodeEntry.tsx`, `components/BarcodeCamera.tsx`, `components/RecallStrip.tsx`, `components/OutbreakStrip.tsx`, `components/PhotoButton.tsx`, `components/PasscodePrompt.tsx`
- Modify: `components/Scanner.tsx`, `components/ScanPanel.tsx`, `components/Results.tsx`

**Interfaces:**
- Consumes: the routes from Tasks 3 to 6; `recallHeadline`, `matchNotices`, `outbreakHeadline`, `resizeToJpeg`, `normalizeCode`

- [ ] **Step 1:** Barcode entry: a numeric field, a "Look up" button and a "Scan with camera" button. A bad code shows "That doesn't look like a barcode. Check the digits." A found product fills Brand, Product name and Ingredients and shows "From Open Food Facts" with the link. `no_ingredients` and `not_found` each say so and point to the label photo or typing.
- [ ] **Step 2:** Camera: rear camera through `getUserMedia`, the built-in `BarcodeDetector` when present, otherwise the `barcode-detector` package loaded on demand. Stop the camera on a hit, on close and on unmount. A refused camera shows "Camera access was refused. Type the number instead."
- [ ] **Step 3:** Recall strip: fetch `/api/recalls` when a product has a brand or name (after a lookup, after a photo read, or on "Check recalls and notices"). Render `recallHeadline`, each hit's details and link, and the lot-code line.
- [ ] **Step 4:** Outbreak strip: fetch `/api/outbreaks` once per session, match in the browser against the product text or every dish, render `outbreakHeadline` and any matching notices with links. Always link to CDC's page.
- [ ] **Step 5:** Photos: shown only when `/api/status` says `photo: true`. Ask for the passcode once, resize in the browser, post, and fill the fields from the result. Map each error code to plain copy. "Ask Claude what's likely in each dish" posts to `/api/infer`.
- [ ] **Step 6:** Run `npm test` and `npm run build`. Commit.

### Task 9: Local verification

- [ ] **Step 1:** `npm test`. Expected: every suite passes.
- [ ] **Step 2:** `npm run build && npm start`, then request each route. Expected with no outside network: `/api/status` gives `{"photo":false}`; `/api/product/12345` gives 400; `/api/product/028400090896` gives 502; `/api/recalls?brand=Acme&name=Bars` gives two `status:"error"` results; `/api/outbreaks` gives `status:"error"`; `POST /api/read` gives 503.
- [ ] **Step 3:** One screenshot of the page at phone width in product mode after a failed lookup. Expected: the strips read "Couldn't check ...", no layout overflow.
- [ ] **Step 4:** Fix what the checks show, re-run the failing check, commit.

### Task 10: Preview deployment (needs the owner's OK)

- [ ] **Step 1:** Ask the owner before creating a Vercel project named `food-scanner` and deploying a preview.
- [ ] **Step 2:** On his yes, create the project and deploy the preview. Tell him which two variables to add himself (`ANTHROPIC_API_KEY`, `SCAN_PASSCODE`) and where.

### Task 11: Live checks on the preview

- [ ] **Step 1:** Request `/api/product/<a real barcode>`, `/api/recalls` for a brand with an ongoing recall, and `/api/outbreaks`. Compare each real response with what the parsers assume.
- [ ] **Step 2:** Where a real response differs, save a trimmed copy as a fixture, write the failing test, fix the parser, redeploy.
- [ ] **Step 3:** Report to the owner what works live, what each source returned, and what still needs his phone (camera scanning, photo reads).
