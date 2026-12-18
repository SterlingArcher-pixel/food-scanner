# Decisions made while building

Calls the builder made where the plan or the design was silent or wrong, each with what it costs if the call was wrong.
Written for the owner. The design is in `docs/superpowers/specs/`, the plan in `docs/superpowers/plans/`.

## Before and during the build

- **Pre-flight.** The final whole-branch review runs after Task 9 and before Task 10 — Task 10 is a publish that needs the owner's OK, so the preview should carry reviewed code; Tasks 10-11 follow his answer — costs nothing if wrong beyond a second look after live fixes.
- **Task 1.** @types/node raised from 20 to 22 — Vitest 5.1.2 requires it and the runtime is Node 22+ — nothing lost if wrong.
- **Task 1.** Fonts load through a stylesheet link in app/layout.tsx, not next/font — next/font downloads at build time and this build machine can't reach Google Fonts — costs a slightly slower first paint; switchable to next/font once builds run on Vercel. *Still true. Listed under deferred items.*
- **Task 1.** Scaffold enables Cache Components, so Tasks 3-5 cache with a "use cache: remote" helper plus cacheLife and call connection() in the handler, instead of fetch-level revalidate — bundled docs say fetch revalidate/dynamic exports are the pre-Cache-Components path; failures throw inside the helper so an outage is never cached — if runtime caching doesn't persist on Vercel, lookups just hit the source more often.
- **Task 2.** Test file annotates `tnf` as Profile and vitest config is .mts — Next's build type-checks tests and Vite warned on the .ts config — assertions unchanged, nothing lost.
- **Task 3.** Added fetchProduct(code, fetchImpl) to lib/product.ts with three tests, and lib/http.ts json() — the plan put the fetch loop in the route, where the outage-versus-missing behavior (Review Focus 1) would be untested — small extra surface, nothing lost.
- **Task 4.** FDA query is status:"Ongoing" AND product_description:"<brand>" with no OR recalling_firm group — grouping syntax couldn't be verified offline; the local matcher still reads recalling_firm — a recall naming the brand only as the firm is missed until Task 11 calibrates against the live API. *Superseded after review: the whole ongoing list is now read and matched in the app.*
- **Task 4.** USDA fetches the whole non-archived list once an hour and matches locally; buildFsisUrl(product) became the constant FSIS_URL — the text filter's matching rules are undocumented and one hourly call is kinder to USDA — if that list is very large the fetch times out and the strip says "Couldn't check USDA". *Still true, and now the phone does the same when the server is refused.*
- **Task 4.** Added lib/recalls/check.ts (fdaHits, fsisActive, checkRecalls) and lib/text.ts with tests; unexpected response bodies throw — puts Review Focus 1 under test instead of in the route — small extra surface.
- **Task 4.** A match alongside an outage reads "Possible recall match. Couldn't check USDA right now."; checkedAt is the older of the two fetch times — plan fixed only the kind; keeps "as of" honest under caching. *Wording now includes the time: "Possible recall match as of [time]. Couldn't check USDA right now."*
- **Task 4.** Test consts ok0/err typed as SourceResult instead of `as const` — readonly tuples fail Next's type check — assertions unchanged.
- **Task 5.** Added cdcNotices(fetchImpl, now) with tests and two more headline strings for one or several matches — the plan left the matched wording and the fetch failure path unpinned — small extra surface.
- **Task 6.** Anthropic-version is 2026-10-21 with the x-api-key header, taken from the current vision guide's curl example; the API overview also lists Authorization: Bearer — matches the plan's test; if Anthropic drops x-api-key the header is a one-line change. *Still unconfirmed against a live photo read.*
- **Task 6.** Added claudeGuard, tooLarge and normalizeInfer with tests; the test file was written by hand with typed fake fetches because the plan's block nests a code fence — covers the check order and Review Focus 5 as unit tests — assertions from the plan are all present.
- **Task 6.** Max_tokens 4000 and text taken from every "text" block — Haiku 5.5 thinks adaptively and may return a thinking block first — slightly higher cost ceiling per read.
- **Task 7.** Added tests/storage.test.ts for the storage helpers and a separate Brand field beside Product name — storage must tolerate missing or throwing localStorage, and recalls need the brand on its own — the rule engine sees "brand + name" as the item name, same as the demo's single field. *Changed after review: the brand is shown but no longer matched against the food rules.*
- **Task 8.** Added lib/messages.ts (lookup and photo copy) with tests; a new lookup clears the previous product first; recall results are keyed to brand+name so an edited product never shows another product's recalls — glue logic that would otherwise be untested or misleading — small extra surface.
- **Task 9.** The plan's screenshot step expected strips after a failed lookup; a failed lookup leaves no product, so the strips were checked after typing a product and pressing "Check recalls and notices" — the app clears the old product on a new lookup by design — nothing lost.

## After the independent review

- **Final.** Regraded to Important and fixed in the pass (reviewer had them Minor): unreadable CDC list being cached for a day; CDC links not held to cdc.gov; brand matched against food rules (every Sprouts-brand item flagged); "frozen/cooked/whole/sliced" counting as product words (plan Review Focus 4); long menus cut without a word; a second Claude pass replacing earlier hints; match headlines with no time (spec asks for it); CDC notices loading only after a button press (plan said once per session); non-English ingredient lists run through English rules; name-only product flags with no "ingredients weren't checked" note — each one lets something unchecked or wrong read as checked — cost if wrong: a larger fix pass than the reviewer's labels called for.
- **Final.** FDA recalls are matched against the whole ongoing list instead of a per-product query, replacing my Task 4 ruling the reviewer disagreed with — the list is 1,030 records in 2 requests, read once an hour for all products — cost if wrong: if FDA's list passes 5,000 records or a page goes missing, the strip says it couldn't check FDA until the cap is raised.
- **Final.** USDA "current" = not archived, English, and (type Active Recall or active notice True) — the live list is mostly inactive alerts back to 2014 — cost if wrong: an alert USDA has marked inactive but that still matters won't show.
- **Final.** CDC notices are read from the CSV behind CDC's page and shown as "recent" for six months, not "current" — the list has no ended flag — cost if wrong: an outbreak still open after six months isn't shown; one that ended last month still is (each links to CDC).
- **Final.** Outbreak matching drops describing words, so "Shell Eggs" matches any egg and "Raw Milk Cheese" any milk-and-cheese product — a miss is worse than an extra notice, and every recent notice is listed anyway — cost if wrong: the strip shows a match more often than a strict reading would. *Superseded after the first live test matched Doritos to a raw milk cheese notice. See the last matching decision below.*
- **Final.** Typed text counts as an ingredient list once it holds more than known label statements — the app can't tell what the person typed — cost if wrong: other front-of-pack wording typed by hand still reads as checked.
- **Final.** Photo reading stays off unless SCAN_PASSCODE is 12 characters or more, and wrong guesses are braked in server memory only — cost if wrong: the owner must pick a longer passcode; the brake resets when the server restarts.
- **Final.** The barcode reader's 959 KB program is committed under public/ with a test tying it to the installed library — cost if wrong: a library update fails the test until the file is copied again.
- **Final.** More words (colors, cooking and cutting words) no longer count as product words — fewer false store-brand matches — cost if wrong: an unbranded product with one real word left gets "add a fuller name" instead of a check.
- **Final.** "Try again" buttons were added to both strips while they were being rewritten (reviewer Minor) — two lines each — cost if wrong: none.
- **Final.** (Reviewer set aside: rule wording, sources and levels) unchanged from the demo, plan forbids edits; stands — cost if wrong: a rule error carried over from the demo.
- **Final.** (Set aside: real response shapes) FDA, USDA, CDC and Open Food Facts shapes were read live through a browser before the fix pass and the parsers rebuilt on them; what's left for Task 11 is whether Vercel's servers are allowed in, USDA especially — cost if wrong: a strip that says "couldn't check" on the preview.
- **Final.** (Set aside: whether claude-haiku-5-5 answers with thinking blocks) both shapes are handled; first live photo read confirms — cost if wrong: photo reads fail visibly.
- **Final.** (Set aside: camera scanning and photo reads on a phone) camera path verified here with a simulated camera through the fallback reader; a real iPhone and a real photo read need the owner — cost if wrong: scanning fails with the new "type the number instead" message.
- **Final.** (Set aside: Vercel settings and deployment) Task 10, needs the owner's OK.
- **Final.** (Set aside: visual fidelity at phone width) checked at 390 px before and after the fix pass; stands.
- **Final.** (Set aside: focus trapping and Escape on the camera and passcode dialogs) both have a visible close/cancel button; stands for a phone-first personal preview — cost if wrong: keyboard and screen-reader users can tab behind the dialog.
- **Final.** (Set aside: menu dishes with only a name reading "No flags found") now a finding: fixed as "Name only" (see above).
- **Final.** (Set aside: offline or poor signal) failures are visible and both strips now have Try again; stands.
- **Final.** (Set aside: rate limiting on the open GET routes) they serve hour- and day-old cached lists and no longer send anything per product to FDA; stands — cost if wrong: someone hammering the URL uses Vercel allowance.
- **Final.** (Set aside: partialPrefetching scaffold default; restaurant inspections, accounts, history) scaffold default left; the rest are non-goals; stands.

## Getting it online and live checks

- **Task 10.** The push is held until the owner says whether the repo should be private or stay public — he was asked for a private repo and the code and design notes (which name him) would become public — cost if wrong: one more message before the preview exists. If it stays public, his name comes out of the notes and the history is squashed before the first push. *Resolved: the owner chose to keep the repo public; his name was taken out of the notes first.*
- **Task 10.** The production deployment is left in place rather than re-pointed to preview-only — the app fails visibly, photo routes are off until secrets exist and then passcode-gated, and a public address needs no Vercel login on the phone — cost if wrong: the app is reachable by anyone with the address before the live checks are finished.
- **Task 11.** When the server can't check a source, the page asks that source itself (USDA's API allows web pages) instead of dressing the server up as a browser — USDA's block on cloud hosts is theirs to set — cost if wrong: about 1 MB on the phone's data the first time each hour, and the phone's address is seen by USDA.
- **Task 11.** Replaces my earlier outbreak-matching ruling — a name matches on the food alone; an ingredient list must also carry the state word (raw, shell, frozen, powdered); for milk, cheese, flour and juice the name must say raw too — every recent notice is listed regardless — cost if wrong: a relevant product whose label words differ from CDC's (a frozen berry blend, "oysters" in an ingredient list) isn't highlighted, only listed.
- **Task 11.** History was rewritten before the first push to take the owner's first name out of the notes (he chose a public repo) — cost if wrong: commit hashes earlier in this ledger no longer exist.
- **Task 11.** The ledger is kept until the owner picks how to integrate the branch, then deleted — a compaction before his answer would otherwise lose the place — cost if wrong: a scratch folder lives a little longer.

- **Going live.** The owner answered "yes" to "merge the branch into main and push it?", so main was fast-forwarded to the tested build and pushed. Cost if wrong: the public address serves this build; Vercel can roll back to the earlier one.
- **Going live.** Vercel didn't build the push that created main, because that commit had already been built as a preview. The production deployment was started by hand from main at the same commit. Cost if wrong: none; later pushes to main build on their own.

- **After the first phone test.** A barcode scan named the product but brought no ingredient list. USDA FoodData Central was added as a second source by barcode, shown with its listing date. Cost if wrong: its listings come from manufacturers and can be out of date or mismatched, so a stale list could hide an ingredient; the screen says to check it against the package.
- **After the first phone test.** Without a USDA key on the server, the phone asks USDA with its public demo key. Cost if wrong: the demo key allows 30 lookups an hour and 50 a day from one address, after which the screen falls back to "no ingredient list".
- **After the first phone test.** An ingredient list that Open Food Facts tags as another language is still used when its words are plainly English. Cost if wrong: a foreign list with two English-looking words would be read by the English rules.

- **Swap cautions.** The owner asked for suggested alternatives on medication flags. The hospital sheets the flags cite name no fruit or juice that is OK in place of grapefruit, pomegranate, Seville orange or star fruit, and the Texas Children's sheet also lists "other oranges" (clementines, tangerines), so the obvious swap would contradict a cited source. Those four flags and St. John's wort show a "Before you swap" caution drawn from that sheet instead of a "Safer choice". The four "limit" rules and the herbal list get nothing new: their sources give no amounts and no substitutes. Cost if wrong: a reader wanting a concrete alternative gets a pointer to their pharmacist or dietitian instead.
- **Second phone test.** Lemonhead Ropes came back without ingredients. Open Food Facts has three barcodes for it, none with an ingredient list, and USDA has no listing under those barcodes, so the lookup behaved as designed and the label photo is the way in. Cost if wrong: none; no change was made.

## Deferred items

Small things found in review or live testing and left for later.

- Cache ages can reach twice the stated time (recalls 2 h, CDC and products 48 h) because a stale answer is served while a fresh one loads.
- Barcodes get no check-digit test, and a short UPC-E code from the camera is looked up unexpanded; both end in an honest "not in Open Food Facts".
- A passcode with a non-Latin-1 character makes the request throw and the prompt doesn't come back.
- The anthropic-version header value is pinned by its own test; confirm on the first live photo read.
- Fonts load from Google with a stylesheet link, the one request the page makes to an outside host.
- FDA links go to the general recalls page; the hit shows the recall number and lot codes instead of a per-record link.
- A hit whose FDA record says "None" for lot codes shows "Lot codes: None".
- The GitHub repo's default branch is the dated working branch because it was pushed first.
- The product and photo routes still don't log why they failed (recalls and outbreaks now do).
- The Texas Children's sheet lists more than the app flags: "other oranges" (clementines, tangerines), several named drinks, and ginger and garlic as supplements. The app flags Seville orange from that sheet, and clementine only as "check" for tacrolimus. Which of these to add is a separate decision.
