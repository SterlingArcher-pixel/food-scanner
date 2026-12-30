# Decisions made while building

Calls the builder made where the plan or the design was silent or wrong, each with what it costs if the call was wrong.
Written for the owner. The design is in `docs/superpowers/specs/`, the plan in `docs/superpowers/plans/`.

## Before and during the build

- **Pre-flight.** The final whole-branch review runs after Task 9 and before Task 10 — Task 10 is a publish that needs the owner's OK, so the preview should carry reviewed code; Tasks 10-11 follow his answer — costs nothing if wrong beyond a second look after live fixes.
- **Task 1.** @types/node raised from 20 to 22 — Vitest 5.1.2 requires it and the runtime is Node 22+ — nothing lost if wrong.
- **Task 1.** Fonts load through a stylesheet link in app/layout.tsx, not next/font — next/font downloads at build time and this build machine can't reach Google Fonts — costs a slightly slower first paint; switchable to next/font once builds run on Vercel. *Superseded: the fonts are served from this site since the receipt.*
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

- **More names and rules.** CBD is a "check" for tacrolimus only, sourced to the FDA label for Prograf (sections 5.17 and 7.3: watch the level, consider a lower dose). Other medications wait for their own labels to be read. Cost if wrong: a cyclosporine or sirolimus patient gets no CBD flag yet.
- **More names and rules.** Potassium chloride, also printed as "potassium salt", is a "check" for tacrolimus, sourced to UCLA's page (limit potassium) and FDA's 2020 guidance (the alternate name). Other potassium additives are not flagged because no source names them. Cost if wrong: a trace amount in bottled water or a sports drink gets the same flag as a salt substitute; the wording says the amount varies.
- **More names and rules.** The clementine rule now covers tangerines, mandarin oranges and Cuties for all three transplant medications. It stays a "check" because Texas Children's says avoid and UCLA says limit. Plain oranges are not flagged: the sheet's "other oranges" doesn't name them. Cost if wrong: a patient whose center follows the Texas Children's sheet strictly sees "check" where their sheet says avoid.
- **More names and rules.** Noni, black mulberry, black raspberry and wild grape juice are "avoid" for the three transplant medications, as listed on the Texas Children's sheet. Only the juices match, not the fruit as a food.
- **More names and rules.** The sodas that sheet names (Sunny Delight, Fresca, Squirt) get no brand-name rule. In Open Food Facts every Squirt and Sunny D listing with ingredients names grapefruit, so the grapefruit rule already fires; Fresca names it in 2 of 4. Brand names aren't matched by design, and "fresca" is an everyday Spanish word. Cost if wrong: a Fresca whose list says only "natural flavors", or any of the three with no ingredient list, gets no flag.
- **More names and rules.** Existing rules now also match the Latin names printed on supplement labels, Spanish and French names (toronja, pamplemousse, naranja agria, lait cru, leche cruda), and more raw fish and raw meat dishes (aguachile, tiradito, kinilaw, kibbeh nayyeh, yukhoe; kitfo as "ask"). These add names, not claims. Cost if wrong: more flags on flavorings and trace ingredients.

- **Label review.** The owner approved every row of the medication label review. Grapefruit and St. John's wort now cite each drug's FDA label beside the hospital sheets; Schisandra has its own flag; CBD covers sirolimus and everolimus; potassium chloride covers cyclosporine; orlistat is an "avoid" for cyclosporine. Each rests on the label named in its source line.
- **Label review.** Four medications were added because their labels name something to flag: everolimus (grapefruit, CBD, St. John's wort as "check"), mycophenolate mofetil (magnesium or aluminum antacids), methotrexate (alcohol as "check") and upadacitinib (grapefruit). Azathioprine, prednisone and tofacitinib name nothing to flag and stay under "Other immunosuppressant". Baricitinib's label wasn't read. The mycophenolate rule rests on CellCept's label only; Myfortic's wasn't read.
- **Label review.** Extended-release tacrolimus is its own choice in the profile, because only those labels say to avoid alcohol. It keeps every tacrolimus rule. Cost if wrong: someone on Envarsus XR who ticked "Tacrolimus" before sees no alcohol flag until they tick the new box.
- **Label review.** The alcohol flags match drinks by word and skip foods that only carry the word (wine vinegar, bourbon vanilla, vodka sauce, root beer, braised in wine). Cost if wrong: a dish that lists wine or spirits as an ingredient with no cooking word shows "Avoid" on extended-release tacrolimus, and a drink sold under a name the list doesn't hold gets no flag.
- **Label review.** Folic acid for methotrexate was not built. Enriched flour lists folic acid, so the flag would fire on most bread, pasta and cereal, and the label's advice runs in opposite directions depending on why the drug is taken.

## The new look

- **New look.** The owner chose this design from mockups: a header split between electric blue and turquoise, one large lime Scan button, and white cards on a pale blue page. Red and amber are kept for flags. Lime and turquoise never appear inside a result, and "No flags found" stays gray, so no color on the page can read as an all-clear. Rules, data and routes are unchanged.
- **New look.** On a phone the page now runs header, safety notice, results, typed entry, profile. Before, it ran profile, entry, results. Cost if wrong: someone who types has to scroll past the results to reach the form, and a first-time visitor reaches the profile last. The header chip links to the profile and says "Add medications" until one is chosen.
- **New look.** The header's Scan button opens the barcode camera, and the form's own "Scan with camera" button is gone. A scan started from the menu view switches back to the product view. Cost if wrong: someone who looks for the camera inside the form doesn't find it there.
- **New look.** "Take a photo" sits in the header with the privacy line under it. The typed-entry panel is named "Type it in", the same words as the header link that jumps to it.
- **New look.** A status message shows under the header, where a screen reader announces it, and again beside the form as a silent copy for someone working there. Cost if wrong: two places to keep in step if the wording ever differs.
- **New look.** The safety notice keeps its full wording and stays above the results. Its box is a neutral tint, not amber, so it doesn't look like a Check flag. Cost if wrong: it reads less like a warning than the amber box did.
- **New look.** The header chip shows the chosen medication, or a count when there are several. Cost if wrong: the medication name is at the top of every screen, where someone nearby or a shared screenshot can see it. The results line already named it.
- **New look.** A flag is a white card with a round marker: a stop shape for Avoid, a triangle for Check, a question mark for Ask. The level is also written out, so color is never the only cue. Ask keeps Check's amber, as before.
- **New look.** On a wide screen the profile sits on the right, so the order on screen matches the order a keyboard or screen reader moves through.
- **New look.** The font is Plus Jakarta Sans, still loaded from Google with a stylesheet link. The dark theme was carried over with its own colors.
- **New look.** Checked at 320, 375 and 1280 pixels wide, light and dark, in desktop Chrome with a phone-sized window. Not checked: a real phone, and the camera on a real device.

## First-time setup and a shorter rule set

- **Setup.** A first visit opens on a welcome screen and two questions, one per screen: which medications, then whether the care team gave a food list. The answers are saved when the person taps Finish. Before, the same questions sat in a profile card at the bottom of the main screen. Cost if wrong: one more screen before a first scan. "Skip for now" is on the welcome screen for that reason, and skipping leaves the food-safety rules on.
- **Setup.** The answers still stay on the phone. No route receives them, and the screen says so before the first question.
- **Setup.** The server can't know whether a visit is the first, so it sends the welcome screen and the scanner together. A short script in the page head reads the phone's saved answers and marks a first visit, and CSS shows one screen or the other before anything is painted. The script must decide exactly as the app does; a test runs both on the same cases. If saved answers can't be read at all, the welcome screen shows. Cost if wrong: a returning visitor with blocked storage sees the welcome screen each time and can skip it.
- **Setup.** The button at the top right of the main screen reopens the two questions with the saved answers filled in. Changes are saved on Finish; Back from the first question leaves them as they were. The profile card is gone from the main screen.
- **Rules page.** "How it decides", the rules table, the sources and the limits moved from the bottom of the main screen to their own page at /rules, linked from the main screen and from the last setup screen. The safety notice stays on the main screen. Cost if wrong: someone who wants a rule's source list has one more tap; each flag still names its own source on the card.
- **Wide screens.** The main screen is one column at every width now that the profile card is gone.
- **Shorter list.** The medication list is down to the transplant drugs: tacrolimus, extended-release tacrolimus, cyclosporine, sirolimus, everolimus, mycophenolate, and "Mine isn't listed". Methotrexate, upadacitinib and TNF blockers were removed. What went with them: the methotrexate alcohol flag, upadacitinib's grapefruit flag, and the Listeria note that showed on deli-type foods for someone on a TNF blocker. A saved profile that named one of the three loses that entry on load and keeps the rest. Cost if wrong: someone on one of those drugs gets food-safety rules only, the same as "Mine isn't listed".
- **Ask your team.** "Avoid" on a medication flag now needs an FDA drug label behind it. Nine medication rules rest on a transplant center's handout alone, and they show as "Ask your team": pomegranate, Seville orange, star fruit, the juices on a center's avoid list, the herbal products on a center's avoid list, pomelo, clementine and tangerine, turmeric, and ginger. The first five showed as "Avoid" before. Each of those five now says in its own text that it comes from hospital handouts. Cost if wrong: a center that does tell its patients to avoid one of these has it shown one level softer here; the care-team list is where a person records what their own center said, and those entries show as Avoid.
- **Ask your team.** When a food is on the person's own care-team list, its handout flag is dropped and the care-team card is the one shown. Otherwise the same food got an "Avoid" card and an "Ask your team" card side by side. A flag an FDA label or CDC is behind is never dropped this way.
- **Who it's for.** The six medications are the ones the app has medication rules for, not every immunosuppressant. Steroids, azathioprine, methotrexate, JAK inhibitors, TNF blockers and other biologics, and chemotherapy are not listed, and some people are immunocompromised without taking any of them. So the last choice reads "Something else, or none of these", with examples and "You still get every food-safety check", and a line under the question says only the listed ones have medication rules. That choice is never counted or named as a medication: the header button reads "Food safety only" and the results line says no listed medication is selected. The rules table says the food-safety rules are for "Everyone with a weakened immune system". Cost if wrong: someone on methotrexate or upadacitinib gets no alcohol or grapefruit flag, though each drug's label names one; putting those two back is the owner's call.
- **Left as it was.** Schisandra shows as "Avoid" for tacrolimus, cyclosporine and sirolimus. Only the tacrolimus label names it. For someone on cyclosporine or sirolimus alone, the card's one source is the Texas Children's sheet, so by the rule above it would be "Ask your team". It was not among the five flags the owner approved changing, so it stays until he decides.
- **Checked.** At 320, 375 and 1280 pixels wide, light and dark, in desktop Chrome with a phone-sized window: first visit, finishing, skipping, coming back, reopening the questions, the rules page, and Tab and Enter through the first screens. Not checked: a real phone.

## More data: category tags and supplement labels

- **Category tags.** Open Food Facts files each product under categories and labels. A short table maps the ones that mean the same thing as a food-safety rule (smoked fish, unpasteurised cheese and raw milk, fresh sprouts, pâté and meat spreads, ham and cooked sausages, camembert, brie and blue cheese, deli salads, tartare and carpaccio) to that rule. A product filed there gets the rule's flag even when its name and ingredient list don't say it. The card says "From its Open Food Facts category", names the category, and says volunteers file products there.
- **Category tags.** They work in one direction. A tag can add a flag. A missing tag never removes one and never makes a product count as checked. Wider families were left out where they hold things the rule doesn't mean: "Prepared meats" also holds raw sausage and bacon, the sushi category holds rolls with no raw fish, and canned or dried sprouts are not raw sprouts. Cost if wrong: a product a volunteer misfiled gets a flag it shouldn't, at the rule's own level, with the category shown as the reason.
- **Category tags.** The tags belong to the product the barcode found. They stop applying when the name on screen is changed to something else, so they can't follow a different product typed over the old one.
- **Category tags.** The tag ids were taken from the names in Open Food Facts' own taxonomy files. They have not been checked against live products, because this workspace can't reach Open Food Facts. An id that is wrong never matches, which leaves the product as it was before.
- **Supplement labels.** NIH's Dietary Supplement Label Database is the third place a barcode is looked up, after Open Food Facts and USDA, and only when neither has an ingredient list. It needs no key. Open Food Facts and USDA carry few supplements and herbal products, which is where St. John's wort, Schisandra, CBD and the herbal "Ask your team" rules apply.
- **Supplement labels.** NIH's search reads every field of a label, so a number can match something other than the barcode. Each hit's label is opened, and it is used only when its own barcode is the scanned one. A stock code with letters in it is not treated as a barcode.
- **Supplement labels.** Only what the label lists as being in the product goes to the rules: the active ingredients with their forms, the parts of a blend, and the other ingredients. The label's cautions and claims are left out. A caution that says "do not take with grapefruit juice" would otherwise raise a grapefruit flag on a product with no grapefruit in it.
- **Supplement labels.** NIH records what a label says and does not check it, and a label can be years old. The message gives the month NIH entered it, says when NIH marks it off the market, and says to check the bottle. Cost if wrong: a formula that has changed since is checked in its old form.
- **Order and outages.** The search stops at the first ingredient list. An outage at any of the three is logged and reported as an outage. Only when nothing answered at all does the phone hear "couldn't reach", and it never hears "not found" on the strength of a service that was down.
- **Checked.** That a barcode search finds the right NIH label was confirmed on one real label (St. John's Wort, Vitanica) by reading NIH's API directly. The screens were checked at 320 and 375 pixels with stand-in answers. Not checked: a live lookup through the app, on a preview or the live site.

## A photo of a meal

- **What it is.** The photo reader now answers a third kind of photo: a plate, bowl or glass of prepared food. It gives the dish's usual name, what it can see that is on the rule list, and what the dish usually contains. Each thing seen is marked sure or not sure. The rule list still does all the flagging.
- **The name comes first.** Nothing is checked until the dish is confirmed. A confident read asks yes or no. An unsure read, or none, opens the name box. Reason: the name does work a photo can't. In a ten-photo trial a Paloma looked like a lime soda, and both eggs Benedict photos hid the egg under sauce. Cost if wrong: one extra tap on every meal photo.
- **Four kinds of evidence, in this order.** Named in the dish name, seen in the photo, likely from the usual recipe, and a look-alike the photo couldn't settle. Named and seen are flagged at the rule's own level. The other two are questions ("Ask") and never more. A recipe's guess outranks a look-alike because it says more than "could be"; a plain sighting outranks the recipe and keeps the recipe's reason beside it.
- **Never a clear result.** A meal can end as flags or as "can't tell", never as "No flags found". Every meal result ends with a short list of what no photo shows for this person: fruit or juice mixed in (only with a medication that has such a rule), raw egg in a sauce, pasteurizing, cooking through, turmeric or ginger. A line is dropped when a flag on this meal already raises it. Cost if wrong: the list reads as boilerplate and gets skipped; it is kept to five lines for that reason.
- **Never told it is fine.** The reader's instructions say never to call food cooked through, pasteurized or safe. It may report pink, raw or runny, and otherwise says nothing about cooking. It is told to ignore people in the photo, and the header asks for other people to be kept out of the shot.
- **The care-team list.** The reader is never sent the profile, so it can't look for foods on a care-team list. A meal result says so when a list exists, and says to add what's in the dish to its name, where the list is matched on the phone.
- **Claude's guesses follow the name.** What the reader thinks its own dish usually contains applies only while the name is still the one it read. Type a different dish and those guesses stop applying; the built-in recipe rules still run on the new name. What was seen stays, because it is about the plate. Asking Claude about a retyped name was added on 28 December 2026, behind a button.
- **A gap this turned up, now closed.** Three foods have two rules each, because two medications have different sources (grapefruit, St. John's wort, potassium chloride). The recipe list and Claude named each food by one rule's id only, so for someone on everolimus alone a Paloma on a menu raised nothing. Each paired rule now says which food it shares, the vocabulary sent to Claude lists each food once, and a name, a guess or a sighting reaches whichever rule is on.
- **Checked.** Tests cover the reader's reply clean-up, the evidence order, the list of what a photo can't show, the confirm steps and the screens. The flow was run at 320 and 375 pixels, light and dark, with stand-in answers from the photo route. Not checked: a real photo read by the app's model, because previews have photo reading off and the passcode is never typed here. The first real meal photo on a phone is that check.

## More names, dishes and sources

- **Why.** The line above a result said "14 medication and supplement rules, 13 food-safety rules". That counts the app in its own units and reads as thin, when one rule stands for dozens of foods. The line now says what was looked for and how many sources stand behind it, counted from the rules that are on for that person. The setup summary and the rules page say the same thing the same way. A care-team list is mentioned only when there is one.
- **The bar for adding.** A name was added when a source read on 19 December 2026 names it, or when it is an unmistakable member of a category a source names (Stilton is a blue-veined cheese). A dish or drink was added when its standard recipe contains the food. Nothing was added to raise a count. Before: 33 rules, 220 names, 55 dishes and drinks, 15 sources. After: 35 rules, 428 names, 190 dishes and drinks, 23 sources. Dishes are counted as the alternatives each recipe line names, so a line such as "fruit salad, cup, plate or bowl" counts once.
- **Sources added, and what each names.**
  - USDA Food Safety and Inspection Service, *Food Safety: A Need-to-Know Guide for Those at Risk* (revised 2019, updated March 2025): raw or undercooked meat, poultry, fish and shellfish (sashimi, sushi, ceviche), refrigerated smoked fish, raw milk, foods with raw egg (homemade Caesar dressing, raw cookie dough, eggnog), raw sprouts, soft cheese from unpasteurized milk, unheated hot dogs and deli meats, refrigerated pâté, and store-prepared deli salads such as chicken and seafood.
  - CDC, *Preventing Listeria infection*: people at higher risk should not eat enoki mushrooms raw. This is the one new food rule.
  - FDA consumer update, *Grapefruit Juice and Some Drugs Don't Mix* (current as of July 2021): names cyclosporine, and says Seville oranges, pomelos and tangelos may act like grapefruit.
  - National Kidney Foundation, *Diet After Kidney Transplant* (updated October 2024): grapefruit, pomegranate, Seville oranges, St. John's wort, echinacea, ginseng, feverfew, and the herbal teas green tea, chamomile, peppermint and dandelion; also sprouts, unpasteurized foods, raw eggs, raw meat and fish.
  - UChicago Medicine (January 2020): pomegranate and grapefruit, including juice.
  - UPMC Children's Hospital of Pittsburgh: steak tartar, rare roast beef, undercooked hamburger, raw oysters, Caesar salad, hollandaise, chocolate mousse, soft-cooked eggs, raw cookie dough and cake batter, soft cheeses, unpasteurized milk and cheese, luncheon meat.
  - Penn Medicine (July 2018): raw clams, oysters, sushi and ceviche, raw or rare meat, raw eggs and foods with them, unpasteurized milk, cheese and cider, bean and alfalfa sprouts.
  - NIH National Center for Complementary and Integrative Health, *St. John's Wort*: names cyclosporine, so it is cited for cyclosporine only.
- **Read and not cited.** FDA's page for older adults and people with organ transplants, and FoodSafety.gov's page for weakened immune systems, name no specific foods. The drink recipes were checked against the International Bartenders Association's official list as summarized on Wikipedia; that is a recipe reference, not a health source, so it is not counted.
- **Levels did not change.** Avoid still needs an FDA drug label or CDC behind it. The one new medication rule (feverfew, dandelion, peppermint tea, from the foundation's list) is marked as resting on a list, so it shows as "Ask your team". Enoki is a Check, because cooked enoki is CDC's safer choice.
- **A card shows three sources.** With more sources per rule, a card names its first three and links to the rest. The drug's own FDA label is listed first, then other federal pages, then hospital and foundation pages.
- **Left for the owner or a reviewer, not built.**
  - Brewed green tea and matcha. The foundation lists green tea as a tea. The app flags only the extract, a choice made earlier on the hospital sheet's wording, and a test holds it.
  - Tangelos, and pomelo for cyclosporine and sirolimus. FDA's page would support both. Seville orange and pomelo could also move from "Ask your team" to "Check" on the strength of that page.
  - Vitamin C supplements, which the foundation lists.
  - Soft cheeses CDC does not name: goat cheese, taleggio, reblochon and other washed-rind cheeses. Pasteurized feta and mozzarella are CDC's safer choices and are deliberately not flagged; a test holds that.
  - Cheese sliced at a deli counter, salad bars and buffets, and unwashed produce. CDC or the foundation names them, but a label or a menu line rarely says so.
  - Gravlax and fish roe, foie gras, bitter-orange liqueurs such as triple sec, salt substitutes, and antacid brand names. Each needs someone qualified to say which side of a line it falls on.
  - Plain "raw chicken" or "raw pork" on a package. CDC's words, but a package of raw meat is meant to be cooked, so it would be a false alarm.
- **Look-alikes found and guarded.** A sweep of about a hundred ordinary menu lines found and fixed: a possessive name ("Paloma's", "Sherry's"), "penne alla vodka", a burger ordered well done, and two words dropped as too risky ("mule" alone, "mead"). Guards were also added for Wiener schnitzel, a dessert coppa, mushroom pâté and vegetable terrine, smoked cheese, Cincinnati metts, horny goat weed, Ambrosia apples and masala chai.
- **Checked.** 254 tests. Not checked by anyone qualified: every added name is a reading of a public page or a standard recipe, and no dietitian or pharmacist has reviewed the list.

## The miss test

Before adding food for its own sake, the app was run on real things it had never been tuned on, to find where it misses. The set and its scorer are in `tests/miss/`; `npm test` fails if any miss or wrong flag appears or goes away without the baseline being updated (`MISS_UPDATE=1`). `MISS_REPORT=1` rewrites `tests/miss/report.md`.

**What's in it.** 394 items read on 19 December 2026, each with its source link:

- 87 package labels: 35 from USDA FoodData Central (smoked fish, salami, deli turkey, beef franks, liver pâté, brie, blue cheese, queso fresco) and 52 from NIH's supplement label database (St. John's wort, ginseng, turmeric, ginger, green tea extract, schisandra, CBD, potassium chloride and the other herbs, plus vitamins and probiotics as controls). Three duplicates with the same text were dropped.
- 307 menu lines from nine restaurants: a sushi bar, a brunch place, a steakhouse, a Peruvian place, a cocktail bar, an Indian place, a deli, a taqueria and a Thai place.

**How it was scored.** For each item the expected flags were written down and committed before the app ran on it. Calls a person could reasonably make either way (goat cheese, steak doneness, turmeric in an unnamed spice blend, alcohol used as a solvent or in a cooked sauce, masago roe) were put on a reviewer list and not scored either way. Labels ran as products; menu lines ran as name plus description with no photo reading, the same as a typed menu with no passcode. The profile had every listed medication on, so every rule could fire.

**Scores, in the order they happened.**

| Stage | Items | Expected flags caught | Wrong flags |
|---|---|---|---|
| First run, before any change | 286 | 146 of 164 (89%) | 11 |
| Half B, held out, before any change | 147 | 82 of 90 | 8 |
| Half B after fixing only from half A | 147 | 85 of 90 | 7 |
| Fresh set C, read after all fixes, run once | 108 | 17 of 18 | 1 |
| All 394 after the last fixes | 394 | 181 of 181 | 1 |

The last row is on items the fixes were made from, so it says nothing about food the app hasn't seen. The fair numbers are the held-out half and the fresh set. Set C is small: 18 expected flags is too few to quote as a rate, so the claim it supports is "caught 17 of 18 on 108 menu lines it had never seen".

**What the misses were, and what was added.** Each fix has a test in `tests/miss-fixes.test.ts`.

- Names: smoked fish with the species in the middle ("smoked rainbow trout", "smoked steelhead", "finnan haddie"); shaved deli meat; franks and wieners; corned beef; a bare "mandarin"; green tea extract named by its marker compounds (EGCG, epigallocatechin).
- Typical recipes: egg white in a drink; sea urchin (uni); hotate; raw quail egg on sushi; littleneck and cherrystone clams; a fish roll with a word in the middle ("salmon avocado roll").
- Wrong flags removed: a red wine vinaigrette and a champagne dressing read as drinks; a Clover Club read as a club sandwich; a frozen Clover Club given the egg white the shaken one has; "sake" as salmon on a sushi menu; a fruit bowl that lists its fruit given a melon guess; jalapeño marmalade read as Seville orange; bitter melon read as cut melon; dried sprout powders and alfalfa leaf in a multivitamin read as raw sprouts; a minced or grilled chicken salad read as a deli salad.
- One engine change: a guard can now belong to a single term (`termNotBefore`), so "Frank's RedHot", "Wiener schnitzel", "Mandarin House" and "corned beef hash" can be ruled out without touching the rest of the rule's words.

**Expected answer changed after the run.** One: feta in a chopped salad was expected to flag, citing the USDA booklet. The rule's own source, CDC, names pasteurized feta as a safer choice, and an earlier test already pins feta as unflagged on purpose, so the expected answer became no flag. It is listed in the report.

**Left as it was until 25 December.** A non-alcoholic "Finto Negroni" (Opius Rubedo, Damrak 0.0 gin, Pathfinder amaro) raised the alcohol flag from its name. The app can't know those brands are alcohol-free, and a rule that drops the flag whenever a line mentions "0.0" would also drop it for a real cocktail with one alcohol-free part. Its menu lists it under "Spirit Free", and the app now reads that heading; see "Menu headings".

**For a reviewer.** The first report left 156 calls to a reviewer. The biggest was that the app asked about turmeric on 32 curries whose spices weren't named. That was settled on 19 December (see "Turmeric and ginger: by amount"), and the turmeric and ginger answers on every item except supplement labels were changed to match; each changed item says so in the report. 83 calls remain.

**What this doesn't cover.** No photos were read, so Claude's reading was not tested. Fifteen USDA searches (coleslaw, chicken salad, cookie dough, alfalfa sprouts, caesar dressing, grapefruit and pomegranate juice, orange marmalade, enoki, and cheddar, mozzarella, orange juice, canned tuna, mayonnaise and chicken noodle soup as controls) were stopped by the shared demo key's rate limit and never run. All menus are from US restaurants. One profile was used.

## Turmeric and ginger: by amount

UCLA's kidney program lists turmeric and ginger under "Foods to Limit" with tacrolimus, in the same row as grapefruit, and gives no amount. Until 19 December 2026 the app flagged them wherever they appeared, and guessed turmeric in every curry. In the miss test that meant 32 curries, dumplings with a ginger dipping sauce, yellow mustard and a cheese colored with turmeric, all asking "Ask your team".

What the evidence says about amount:

- A 2017 case report (PubMed 28104136) describes a liver transplant patient whose tacrolimus level rose to 29.9 ng/mL, with kidney injury, after a recent high-dose intake of turmeric with his food. Summaries of the case put it at 15 or more spoonfuls a day.
- A 2023 case report in the European Journal of Hospital Pharmacy (Boissiere and others, "Spice-drug interactions") gave a kidney transplant patient on tacrolimus 10 g a day of turmeric, then curry, then ginger, for four days each, and saw no change in tacrolimus levels. The authors call the effect negligible but say more study is needed.
- The other evidence is a rat study (Egashira and others, 2012) in which turmeric and ginger juice raised tacrolimus levels.

So the rule now fires only where turmeric or ginger is the main ingredient: a supplement (the label says "other ingredients", capsules, mg, standardized, curcuminoids), the first ingredient on a label, a product named as a shot, juice, tea, powder, root or the spice itself, or a menu drink made mostly of it (a turmeric or ginger shot, juice, tonic or tea, golden milk). A dish seasoned with them, a sauce, a drink like a Moscow mule, and turmeric used as a color are not flagged. A meal photo no longer lists them as a blind spot.

This is a judgment call made on the evidence above. It is not a clinical review, and a transplant pharmacist may draw the line differently, for example for someone who cooks with turmeric every day. The flag text says why it fired and still sends the person to their team.

## Reviewer calls settled

After the turmeric change, 83 calls in the miss test were still left to a reviewer. On 19 December 2026, 67 of them were settled from a source or a standard recipe and moved into the score; 16 remain. Each one, with its reason, is in `tests/miss/report.md`.

**What settled them.**

- **Alcohol (13).** The FDA labels for Envarsus XR and Astagraf XL say to avoid alcoholic beverages, and no mention covers alcohol in food, medicines or supplements. So tinctures, wine cured into salami, Armagnac in pâté, mirin in a cooked sauce and sherry in a vinaigrette are not flagged. On a package, alcohol now counts only when it is the drink itself: in the name, as the first ingredient, or in an alcohol statement such as "5% alc/vol". The tinctures still get their herbal or schisandra flag.
- **Cheese (22).** CDC's riskier list is soft cheese made from raw milk, and it lists pasteurized feta and mozzarella, and soft cheese heated until steaming, as safer. Goat cheese, burrata and Boursin are not flagged; paneer cooked in a sauce or fried is not flagged; queso fresco doesn't also need the soft-cheese flag, because its own rule already says Avoid; and blue cheese and Roquefort don't need a second "unpasteurized" flag, because the soft-cheese flag already asks.
- **Eggs (11).** Remoulade and spicy mayo usually start from bottled mayonnaise; the app keeps asking only about house-made mayo and aioli. Scrambles and "2 eggs any style" are not flagged, since the diner picks. Now asked about: a Thai fried egg (kai dao), chupe, and homemade ice cream spelled "ice-cream", which the existing line missed.
- **Raw fish (5).** CDC lists raw fish including sushi. Masago, tobiko and other fish roe on a roll now count; a California roll that lists no roe does not.
- **Meat (7).** Steak with no doneness named is not flagged, since the diner picks. Nam tok and other Thai grilled beef salads are now asked about.
- **Juice (2).** FDA needs no warning label on juice sold by the glass at juice bars and some restaurants. A juice line that mentions fresh fruit is now asked about; juice by the glass with no such word is not.
- **Other (7).** Shelf-stable smoked fish and pâté still flag, because nothing on those labels says they're canned and the card names shelf-stable as the safer choice. Grapefruit bitters still flag, because grapefruit is an FDA-label avoid and the app doesn't judge safe amounts of it. Salami in a cheese spread and fried hot dogs still flag. A meatless deli roll and magnesium oxide in a multivitamin don't: CDC's list is deli meat, and the mycophenolate rule is about antacids.

**Still open (6).** Green tea extract used as a preservative; curaçao (bitter orange peel) for the Seville orange rule; a bar's house apple juice; lox cooked into a scramble, which CDC calls safer but the app shows as Avoid; and whether deviled eggs or a lobster roll's slaw count as premade deli salads.

**Needs the menu's context (10).** A deli's "Turkey", "Ham" and "Chicago Style" are cold cuts and hot dogs only because the section heading says so, and a house-pressed green juice that says neither juice nor fresh. The fix is to carry a menu's section heading into each line it covers, for both typed menus and photos.

## Does it work: a check of the live site

On 23 December 2026 the live site was used from start to finish on a browser that had never opened it: setup, a supplement barcode, a soda barcode, short barcodes, a typed menu, and the recall and outbreak checks. Photo reading was not tested, because it needs the owner's passcode.

**What worked.** Setup, the three product databases, USDA's block on the server being covered by the phone asking USDA itself, CDC's notices, and the menu check (a Caesar, a Paloma and a salmon avocado roll flagged; a Margherita pizza and a tikka masala not).

**What didn't, and what changed.** Tests are in `tests/works-first.test.ts`.

- **The answer was off screen.** After a lookup or a photo the page stayed where it was, with the result below the header or above the form. The page now moves to the result.
- **A recall USDA lists only in a PDF read as "No match found".** Recall 026-2026 (Kayem Foods, about 1.58 million pounds of ready-to-eat meat and poultry, 17 October 2026) names no products in the record. The firm's own brand now gets a warning, and other meat and poultry products are pointed to the notice, because a firm can sell under brands the record doesn't name.
- **Recall warnings for other products.** A can of Coke warned about a Minute Maid recall and a 2018 Diet Coke one. A record is now a possible match only if it names a word that is the product's own, or every word it has, and started within five years. The rest are counted in the headline as related and folded away, never dropped.
- **Barcodes that can't be real.** A row of zeros brought up tortilla chips. The check digit is now worked out, so a mistyped digit is caught before it can bring up a different product. Short codes on cans and gum are also looked up by their full 12 digits.

**Checked against the real lists that day** (1,055 open FDA records and USDA's current recalls and alerts): 40 everyday products, none warned, where 4 of them had matches before; 20 recalled products, 19 warned and the twentieth was the Kayem case above, fixed since and covered by a test. Both lists of products were written by hand, so this shows the rule works on ordinary names and is not a measured rate.

**What it costs if it's wrong.** A recall that shares only an everyday word with the product, such as another chicken product from the same brand, is now folded under "See related recalls" instead of shown in red. A person who doesn't open it could miss it.

## Menu headings

Built on 25 December 2026. A menu line often leaves out what its heading already said: "Turkey" under Cold Sandwiches, "Chicago Style" under Franks, a wine's name under Wines by the Glass. Until now the app read each line alone. Ten reviewer calls waited on this.

**Where a heading comes from.**

- A typed or pasted menu: a line that ends in a colon is a heading, and the dishes below carry it until the next heading or a divider line (`---`). Nothing else is taken for a heading. A dish that was mistaken for a heading would go unchecked, so the app doesn't guess. Headings don't count toward the 60-dish limit.
- A menu photo: Claude is asked for the heading each dish is printed under, copied as written, and for an empty one when it can't tell which heading a dish belongs to. Where a heading sits under a wider one it is asked for both: "Raw Bar > Oysters". The headings land in the menu box with the dishes, each on its own line, so a wrong one can be seen and fixed.
- "Ask Claude what's likely in each dish" now sends each heading with its dishes. Still only menu text is sent.
- The results show each heading once, above the dishes read under it.

**What a heading can do.** It is read as if it were printed in front of each dish under it.

- It hands down a food it names, as a question. The rule's own words in the heading count ("Sashimi", "Wine by the Glass", "Smoked Fish"), and so does a typical-recipe line ("Ramen", "Burgers", "Fresh Juices"), and a short list of heading words that name no food themselves: hot dog headings ("Franks", "Specialty Dogs") and drink headings ("Cocktails", "Draft", "Bottled & Canned", "Straight Up", "Italian Reds").
- A heading that joins two things counts only when each part names the food. "Beer & Wine" does. "Burgers & Dogs" doesn't, for either.
- Two cases need the dish's own words too: under a cold-sandwich or deli heading, a line that names turkey, ham, chicken or beef asks about deli meat, and plain tuna asks about deli salad. A deli brand named in the line ("Boar's Head buffalo chicken") does the same under any heading.
- A dish that is plainly cooked, meatless or alcohol-free is left out: shrimp cocktail under Raw Bar, a soy dog under Hot Dogs, a beer marked NA under Beer, a roll named only for vegetables under Sushi. So is everything under a heading that says cooked or vegetarian, or that lists extras ("Burger Add-Ons", "Toppings").

**Three limits, kept on purpose.**

- A heading only ever adds a question. "Tuna" under Sashimi shows "Ask or check first", where "Tuna Sashimi" on its own line shows "Avoid". A heading can be read wrong, typed wrong, or sit over a mixed list, and a question is right in each of those cases.
- A heading takes a flag away in two cases only, and each leaves a note on the dish. Under a heading that says no alcohol ("Zero Proof", "Mocktails", "Non-Alcoholic"), the alcohol flag is dropped and the note says to check with the server. Under a sushi heading, a dish named just "Sake" is salmon: the alcohol flag is dropped, the note says why, and the raw fish question stays.
- A no-alcohol heading is four words at most and makes no offer. A real menu prints "Make it a Mocktail with Ritual Zero Proof Spirit Alternative" above its cocktails. Read as a heading, that line must not clear the drinks below it, and it doesn't.

**How it was tested.** Three new sets of real menu lines, 649 lines from 16 restaurants, each with its answers written down before the app ran on it. They were read as item names under their headings, with the ingredient list where the page gives a short one.

| Set | When it was read | Lines | First run | After its fixes |
|---|---|---|---|---|
| D | Before the general rule. The first heading rules were already written. | 237 | 96 of 150 caught, 6 wrong | 150 of 150, 0 wrong |
| E | After the general rule was written from D. Blind. | 269 | 141 of 169 caught (83%), 16 wrong | 163 of 169, 0 wrong |
| F | After the fixes from E. Blind, scored once. | 143 | 97 of 101 caught, 3 wrong | 101 of 101, 0 wrong |

The first-run column is the fair one. The last column is on lines the fixes were made from.

- Set D's first run caught every hot dog and every cold sub it expected. All 54 misses were wine, beer, sake and cocktail lists and raw sushi whose only clue was the heading. That is what the general rule was written for.
- Set E's first run is the blind test of that rule. Its 28 misses: 20 drinks under headings the rule didn't know ("Italian Reds", "Bold Reds", "Bottled & Canned"), a whiskey drink under "Straight Up", a sweet tea vodka excused for the word tea, and six oysters under a heading two levels up. Its 16 wrong flags: vegetable and cooked rolls, and cooked shrimp, crab and lobster, asked about raw fish under sushi and raw bar headings (11); the Frank Family winery read as a hot dog (3); a non-alcoholic Cabernet; and "Sake / Salmon".
- Set F's first run is the blind test of the finished rules: 97 of 101, with 3 wrong flags, on four menus. Four menus is too few to quote as a rate. Its misses were two slaw dogs that a rule of mine left out as sides, "Little Necks" written as two words, and a sparkling rosé. Its wrong flags were "Sake" as salmon under Nigiri, twice, and white wine in a mussel broth.
- All 1,043 items now: 608 of 614 expected flags caught, 0 wrong. The six misses are the oysters under "East Coast" and "West Coast", kept in the baseline as known misses.

**Words that only looked like a flagged food.** The new menus also turned up mistakes that have nothing to do with headings. Each has a test in `tests/menu-headings.test.ts`: a beer marked NA after its name; a non-alcoholic wine named before its grape (the engine now looks back 32 characters instead of 18); sake beside salmon; Melon de Bourgogne, a wine grape, read as cut melon; Frank as a family name; a cobbler read as a Cobb salad; futomaki and vegetable rolls asked about raw fish for being maki; clams written "Little Necks" and "Top Neck"; sparkling rosé and brut; wine listed among a sauce's ingredients.

**The ten reviewer calls.** Nine are settled, not ten. Eight are settled by the heading: five deli meats and the tuna under "Boar's Head Cold Sandwiches", and two hot dogs under "Franks". One is settled by the brand in the line. Each moved from the reviewer list to the scored answers, and the report says so. The tenth, a green juice under "Fruity Beginnings", isn't settled: neither the line nor its heading says juice. The Finto Negroni's wrong flag is gone.

**What changed about set C.** Set C was scored once, blind, on 19 December: 17 of 18. The deli lines fixed here are in set C, so it is now a set the app has been tuned on, like A and B. The 17 of 18 stays true of that day's version.

**Choices made along the way.**

- A soft drink's name doesn't excuse a drink under a drinks heading. The first version left out anything named tea, soda or water. Set E had "Eddy's Sweet Tea" under Vodka, and a Long Island Iced Tea is the same case. An alcohol question on a real iced tea costs less than no question on a vodka.
- Octopus still gets the raw fish question under a sushi heading. It is usually boiled, but takowasa is raw.
- Shrimp, crab and lobster don't, unless the name says sweet shrimp, spot prawn or raw. A raw bar serves them cooked, and a raw preparation says so in its name: crudo, ceviche, tartare.
- A side is left out from under a hot dog heading only when its name ends as one: "Chili Cheese Fries", but not "Slaw Dog".
- In a heading, "club" means a sandwich only as "Clubs" or "Club Sandwiches". "Kids Club" is a children's menu.

**Not covered.** No photo was read, so nothing here shows how well Claude assigns headings from a real menu photo. All 25 restaurants are in the US. One profile was used, with every listed medication on. Menus printed as abbreviations ("Spi A/T", "W.T") are mostly left to a reviewer.

**Published on 25 December 2026.** The live site was then opened in a browser that holds no real profile, with a made-up one that includes tacrolimus extended-release, and the "Menu with headings" sample was loaded. The five headings showed above their dishes. Turkey and Tuna under "Cold Subs", Coney Island under "Hot Dogs", and both fish under "Sashimi" each got a question marked "Likely, from the menu heading". The wine under "Wine by the Glass" got the alcohol question. The Faux Negroni under "Zero Proof" showed no flag and the note that the alcohol flag was dropped. That browser can't go narrower than 500 pixels, so phone widths were checked only on the same code before it was published. No menu photo was read on the live site either.

## My kitchen

Built on 25 December 2026, on top of the menu-headings change. A product that was checked once can be recalled a week later. Until now the app only looked at what was on screen, so nothing told the person about food already at home.

**What it does.**

- Under a product's result there is "Save to my kitchen". It keeps the brand, the name, the label text, the day, and the category tags a barcode brought with it. Menus and meal photos can't be saved.
- The list is at `/kitchen`, with a link at the foot of the scanner. It holds 60 products. Saving the same brand and name again updates the saved copy.
- Every saved product is checked against the FDA and USDA recall lists when the app is opened, when a product is added, and when the app comes back into view after ten minutes. The scanner shows one line with the answer and a link to the list.
- The list is grouped: possible recall match, avoid, ask or check first, no flags found, and not checked. Flags are worked out on the spot from today's answers and today's rules, so nothing about flags is stored and a changed medication changes the list.
- Remove takes an item off. Undo puts it back where it was until the page is left.

**What is stored, and what is sent.**

- The list is in the browser's storage under `fs.kitchen`. No server holds it.
- One request, `POST /api/recalls`, carries each item's brand and name in its body. They are in no address, so they are in no access log. The server reads both lists once for the whole batch through the hour-long cache it already had, matches, and answers. It stores nothing. Its log gets the line it got before when a list can't be read: which list, and why. No product is written to it.
- The medication profile, the care-team list and the ingredient text are never sent.
- USDA still refuses the server, so the phone downloads USDA's list itself: about 1 MB when it was measured in December, kept for an hour while the page stays open. With something saved, that download now happens when the app is opened, where before it happened only on "Check recalls and notices".

**Wording kept.**

- Never "safe" and never "not recalled". The line reads "Possible recall match on 2 of your 10 saved items as of [time]", "No match found for your 10 saved items in FDA or USDA lists as of [time]", or "Couldn't check FDA or USDA right now. Your saved items haven't been rechecked."
- An item with too little of a name to match is left out of the "No match found" count, and the line and the item's card both say it wasn't checked.
- A photo that showed no ingredient list is saved as that. Its label wording can raise a flag, and it can never read "No flags found".
- A recalled item with no flags shows no "No flags found" label beside its recall.

**Choices made along the way.**

- A possible match stays on screen through an outage. If a list can't be read on a later check, the match it gave earlier is kept, the card says "This match is from an earlier check", and the line says the list couldn't be checked. It goes when that list is read again without it. Cost if wrong: a recall that was closed in the meantime stays on screen until the next good read.
- The time after "as of" is the oldest data used: the server's fetch time, or the time the phone downloaded a list it supplied in the server's place. The single-product line had the same gap, up to an hour, and now uses the same rule.
- There is no "Check again" button while both lists were read. The lists are re-read at most once an hour, so the button would return the same answer with the same time. "Try again" appears only after a list couldn't be read.
- Recalls that share only a brand or an everyday food word sit behind "See related recalls" at the foot of the card and don't move the item up. Cost if wrong: the same as recorded under "Does it work".
- The last answer is held only while the page is open. After a reload with no connection the list says it couldn't check and shows no earlier match.
- A complete answer stands for ten minutes. An answer with a list missing doesn't stand at all: the next screen to open tries again.
- The server's answer is checked for shape before it is used. Anything else counts as both lists not checked, and the phone then reads the lists itself.
- An item is its brand plus its name. Two sizes or flavors that share both are one item.
- A list of sixty meant every recall record was broken into words sixty times: 0.8 seconds for 60 products against 1,100 FDA and 120 USDA records in a test here. Each record is now broken into words once per list, which took 0.05 seconds. The matching rules didn't change, and the earlier recall tests pass unchanged.

**How it was tested.**

- 87 new tests: 85 in `tests/kitchen.test.ts`, `tests/kitchen-screens.test.ts` and `tests/kitchen-store.test.ts`, and 2 added to `tests/browser-fallback.test.ts`. Each was written before the code it covers. The code that decides when the list is checked was first written without tests; it was taken out and written again from tests. The whole suite is 456 tests.
- In a browser at 375 and 320 pixels wide, light and dark, with made-up products and made-up recalls. The app's own batch route ran for real; FDA and USDA were stood in for. Saving, updating, the scanner's line, going to the list and back without a second request, the five groups, both kinds of match, related recalls, Remove and Undo, opening with nothing reachable, opening with only USDA unreachable, and a match kept through an outage two hours later, all read as written above. No sideways scroll, nothing to tap under 44 pixels, no page errors.

**Published on 25 December 2026, and checked on the live site** in a browser that holds no real profile, with a made-up one.

- FDA's real list, 1,055 open records that day, was read through the batch route. A product on it (Neurogum Energy & Focus Peppermint Mints, recall H-0289-2027) was saved and came up as a possible match with FDA's own reason and lot codes. A made-up product saved beside it did not match. The line read "Possible recall match on 1 of your 2 saved items as of Dec 25, 5:42 PM."
- Reopening the site checked the list again by itself. Remove, Undo, the wording for a list of one, and Try again all worked.
- The site's log for those requests held no product name. It held what it held before: USDA's refusal of the server, once per request.
- USDA's list could not be checked. USDA answered that browser with "Access Denied", as it answers the server, so every line ended "Couldn't check USDA right now." That wording is correct. Whether a phone on an ordinary network gets through was not seen that day. The check on 23 December, made the same way, did get USDA's list.

**Not checked.**

- USDA's real list, for the reason above.
- A real phone.
- Safari on an iPhone. WebKit's stated rule is that a site's stored data is deleted after seven days of Safari use without a visit, and that a site added to the Home Screen keeps its own count. That would erase this list, and the saved answers with it. The page says so. Nobody has watched it happen with this app.

## A plate that never got an answer

Built on 28 December 2026. A first-time tester pointed the app at a plate of food. It kept going and never named the food.

**What was found.** Each of these was reproduced on a local copy of the live code before anything was changed.

- The big Scan button opens the barcode camera, on the main screen and at the end of setup, where it sat under "Scan your first food". Pointed at something with no barcode, the camera showed "Hold the barcode inside the frame." and looked for one without end. Two minutes in, nothing had changed and Close camera was the only button.
- "Take a photo" had no time limit on the phone, one fixed sentence for progress, and no way to stop. With a read that never answered, the screen still said "Reading your photo. This can take up to a minute." at 100 seconds, with every button switched off. The server waited 90 seconds for Claude.
- Every failed read said "Claude couldn't read that. Try again, or type the text." whatever the cause, and a plate has no text to type. The server threw the cause away and logged nothing, so afterwards nobody could tell what had happened. Vercel's free plan keeps logs for an hour, and its request history needs a paid plan.
- Which of these the tester met isn't known. The first is the likelier one: it is where the largest button leads, and it needs no passcode.

**What changed.**

- **The barcode camera.** With photo reading on, its first line is "Hold a barcode inside the frame. For a plate of food, a menu or a label, take a photo instead." and it has a "Take a photo instead" button. That button opens the phone's own camera, at full resolution, and the barcode camera closes behind it. After 8 seconds with no barcode the line becomes "No barcode found yet. If this is a plate of food, a menu or a label, take a photo instead." and the photo becomes the main button. The camera keeps looking, so a package that is slow to line up is still read. A camera that was refused or isn't there no longer leaves a black box on screen, and it offers the photo as well as typing the number. With photo reading off, the lines point to typing and there is no photo button.
- **Setup's last screen** says "Scan your first food" only where the camera can hand off to a photo. Otherwise it says "Scan your first barcode".
- **A photo read** has one limit on the phone, 75 seconds, covering opening the photo, sending it and the answer. The server now waits 60 seconds for Claude, so its own answer about a slow read reaches the phone first. While it runs there is a moving bar, the seconds so far, and Cancel. After 20 seconds the line becomes "Still reading your photo. This can take up to a minute." The bar and the seconds are hidden from screen readers, which hear the line when it changes and not every second. With motion turned off the bar is left out and the seconds carry it.
- **The menu question** ("Ask Claude what's likely in each dish") runs under the same limit, with Cancel beside its button as well as in the header.
- **A failure says its cause.** Took too long. Busy right now, try again in a minute: a rate limit, or trouble on Anthropic's side. Not working on this site right now: the key, billing, permissions, the model name or the request itself, where trying again won't help and isn't suggested. An answer that couldn't be used. A photo that couldn't be sent, or couldn't be opened. Stopped by the person, or by the time limit. Each photo line ends with the way forward that always works and is named like the button on the main screen: type it in.
- **Closing the passcode box** without a passcode now says that no photo was sent and that typing still works.
- **"Type it in" has a tab named "Menu or dish"**, where it said "Menu". Every failed photo read now points to typing, and a plate needs somewhere to go.
- **The server writes one line per Claude call:** how it went, how long it took, the size of what was sent, why the model stopped, how many tokens it read and wrote, and whether it reasoned first. For example `[read] ok kind=meal ms=8424 chars=412345 stop=end_turn in=3912 out=215 thought=yes`, or `[read] failed reason=claude_setup detail=status_401 ms=312 chars=412345`. Every value is a number or a short word from a fixed set; anything else is cut to 20 letters, digits and underscores. The line never holds the photo, a name, an ingredient, the passcode or the key, and a test checks that.

**Looked up in the Claude API documentation that day.**

- The photo model, Claude Haiku 5.5, reasons before it answers unless told not to, at medium effort. That reasoning counts against the 4,000 tokens the app allows for the answer, and it adds time.
- An answer that runs out of room stops mid-way. The app now tells that case apart ("cut off") and logs it with the model's own counts.
- This model generation uses images up to 2,576 px on the long side at full size. The 1,600 px the app sends is all used, so shrinking it further would cost legibility on labels. *Superseded: 1,600 px was below what the model can read. See "Sharper photos, and a second one".*

**Left alone, on purpose.**

- The model's settings: effort, reasoning and the token allowance. Nothing here can measure a real read, because no real key is used in testing. The log line now records how long each real read takes and whether the model reasoned first. Tune from those numbers, not from a guess.
- The big button still opens the barcode camera first. Making a photo the first thing it does is a product decision: each photo costs money and needs the passcode.
- One camera that reads barcodes and also takes the photo itself. The live picture is lower in resolution than the phone's own camera, which would hurt ingredient lists, and it can't be tried on a real phone from here.

**Checks.**

- 44 test files, 503 tests. Build, type check and lint clean, with the one standing font warning.
- In a browser at 375 and 320 px wide, with stand-in answers and no real key, passcode or photo: a first visit through setup, the camera on a picture with no barcode, the line and the buttons before and after 8 seconds, the hand-off to the phone's picker, the passcode box, the waiting panel, and the answer. Then Cancel; a read left alone until the limit; each failure's line; the passcode box closed, and a wrong passcode; photo reading off; a camera that isn't there; a real barcode still read; the menu question. Nothing under 44 px, no sideways scroll, and the whole camera view fits a 320 by 568 screen.
- One request to each local Claude route, sent with a placeholder key, reached Anthropic and was refused with a 401. Each route answered `claude_setup`, which the phone words as "isn't working on this site right now", and the log lines read `[read] failed reason=claude_setup detail=status_401` and `[infer] failed reason=claude_setup detail=status_401`. A wrong passcode was refused before Claude was asked and left no line.
- The earlier meal-photo, menu-heading and works-first flows were run again and behaved as before.

**Not checked.**

- A real phone, and a real photo read by the real model. Neither has been seen to work on the live site yet.
- Safari on an iPhone opening its picker from the camera view's button. The same call already opens it from the result's "Photograph the ingredients" button.
- The test link. The three variables are set for Production only, so a branch's preview has photo reading off and shows the barcode-only wording.

**Published on 28 December 2026.** `main` went from `e7285fd` to `872bf8e` by fast-forward, after a fresh run of the 503 tests, the build, the type check and the linter on that commit. The production deployment was ready on the live address about twenty seconds later.

Checked on the live site that evening, in a cloud browser with a made-up profile. No passcode was typed and no photo was sent.

- The status check says photo reading is on.
- The header has the new line: "Scan reads a barcode. A photo can be of a plate of food, a menu or a label."
- Scan, in a browser with no camera, showed "The camera isn't available here. Take a photo instead, or type the number." with the photo as the main button and no black box. Tapping it opened the picker and closed the camera view. The picker was closed without a file, and nothing changed on screen.
- "Type it in" has the "Menu or dish" tab. The made-up deli turkey sample still raises its flag, and CDC's notices still load.
- The site's log for the twenty minutes around the publish was empty: no errors, and no photo read yet.

Not checked on the live site: the line that appears after 8 seconds, which needs a camera; a photo read, which needs the passcode; and a phone.

## Two ways in

Built on 28 December 2026, the evening the plate fix went live. The owner's ask: nobody should find out by waiting that a camera wanted a barcode. Offer the two choices up front.

**What changed.**

- The main screen has two round buttons side by side where it had one. "Scan barcode" has "Packaged food" under it, and "Take photo" has "Plate or menu" under it. "Type it in" sits below them. Each caption is tied to its button for screen readers.
- "Scan" alone was read as "scan my food". Each button now names the thing it reads.
- Both are on the page from the first moment. The photo choice is taken away only when the site says photo reading is off, so where it is on, nothing moves when that answer arrives. Before, "Take a photo" appeared a moment after the page did.
- The line under them is the privacy line alone: "Keep other people out of a photo. Photos go to Claude to be read and aren't stored. Your profile is never sent."
- The last setup screen has one button, "Check your first food", which goes to the main screen. It used to open the barcode camera. The main screen is where both choices are and where the privacy line is, so a first photo is taken with that line in view. Opened again later, the button says "Go to the main screen".
- The barcode camera keeps its "Take a photo instead" button and the line that appears after 8 seconds with no barcode. Nobody has to wait for that line. It is there for someone who picks the barcode by mistake.

**Calls made.**

- "Take photo", where the ask said "upload plate". On a phone the button opens the camera or the photo library, and it reads menus and labels as well as plates.
- The caption says "Plate or menu" and leaves out the label, so both captions are one line and the choice reads at a glance. A label is still named where it matters: in the barcode camera, and in each message after a barcode that wasn't found.
- Barcode first, on the left. It costs nothing and needs no passcode.

**Checks.**

- 44 test files, 508 tests. Build, type check and lint clean, with the one standing font warning.
- In a browser at 375 and 320 px wide, light and dark, with stand-in answers and no real key, passcode or photo: both buttons the same size on one line, each with a one-line caption; Take photo opens the picker and a chosen photo is read; Scan barcode opens the barcode camera; nothing moves when the status check answers yes; the photo choice goes and the barcode sits in the middle when it answers no; Tab order, the focus ring on the round photo button, and both buttons' names; a first visit ends on "Check your first food" and lands on the two choices with no camera opened. Nothing under 44 px and no sideways scroll.
- The plate-fix checks were run again against the new layout and passed. The earlier meal-photo, menu-heading, works-first and kitchen flows gave the same output as before, apart from the header's height.

**Not checked.** A real phone.

**Published on 28 December 2026.** `main` went from `872bf8e` to `528f15f` by fast-forward, after a fresh run of the 508 tests, the build, the type check and the linter on that commit. The production deployment was ready on the live address.

Checked on the live site right after, in a cloud browser with a made-up profile. No passcode was typed and no photo was sent. Both choices were there with their captions. Take photo opened the picker, which was closed without a file. Scan barcode opened the barcode camera view, which in a browser with no camera offered the photo or typing. The site's log for the past 55 minutes was empty: no errors, and no photo read by anyone yet.

## The passcode switched off, for now

Built on 28 December 2026. The owner asked to take the passcode away while family try the app.

**What changed.**

- One switch, `PASSCODE_ON` in `lib/limits.ts`, is false. Photo reading and the menu question then need only the Claude key, and nobody is asked for anything. Set it to true and publish to bring the passcode back; everything behind it is still there and still tested.
- With it off, one connection gets 20 photo reads and menu questions an hour, and everyone together gets 200 a day. Past that the screen says "That's the limit on photos for now. Try again later, or type it in." A refused call isn't counted, and Claude isn't asked.
- A passcode a phone saved earlier isn't sent while the switch is off, and stays on the phone.

**What it exposes.** Anyone with the address can send photos that are read on the owner's Claude account, and the repository is public, so the address isn't a secret. The most one read can cost at that day's prices is about a third of a cent: up to about 7,000 tokens in at $0.10 a million, and 4,000 out at $0.50 a million. 200 of them is about 55 cents. The two limits live in the server's memory, so a restart or a second copy of the server starts the count again. The owner's own spend limit in the Claude Console is the only hard cap.

**Checks.** 45 test files, 517 tests, with both settings of the switch covered; build, type check and lint clean. In a browser at 375 and 320 px with stand-in answers: a new phone goes from setup to a photo to the answer with nothing asked, the limit's line shows, and a saved passcode isn't sent. The two-choices and meal-photo checks passed again. One real request to a local copy with no passcode set got past the gate and was refused by Anthropic, because the key was a placeholder.

**Published on 28 December 2026.** `main` went from `528f15f` to `536c87a` by fast-forward, after a fresh run of the 517 tests, the build, the type check and the linter.

**What the first real call showed.** With no passcode in the way, one menu question with three made-up dishes was sent from the live site. It got past the gate, and Anthropic refused it with a 400 in 255 ms: `[infer] failed reason=claude_setup detail=status_400`. The screen said "Asking Claude isn't working on this site right now." A bad key gives a 401, so the key is recognised. The request holds nothing that API version removed. A 400 is also what Anthropic returns when the account has no credit left, or has reached a spend limit its owner set, and one of those is the likeliest cause. The log keeps the status and not Anthropic's reason, so this isn't confirmed. The photo route uses the same key, model and call, so photos fail the same way until it is fixed. The status check only sees that a key is set, not that it works.

## Why Claude said no

Built on 28 December 2026. The first real photo from a phone, a cup of soup, was opened, shrunk and sent, and Anthropic refused it with the same 400 in 277 ms: `[read] failed reason=claude_setup detail=status_400 ms=277 chars=639560`. The log had thrown away the reason that came with it.

The log line now has `why=`, one word from a fixed set: no_credit, billing, spend_limit, account_disabled, bad_key, no_permission, not_found, request_field or other. It also has Anthropic's own request number, which finds the call in the Claude Console. Anthropic's message itself is never logged, because it can repeat part of a request. 45 test files, 519 tests. A call to a local copy with a placeholder key logged `why=bad_key`.

**Published on 28 December 2026** (`536c87a` to `fc47ebf`), after a fresh run of every check. One question from the live site then gave the cause: `[infer] failed reason=claude_setup detail=status_400 why=no_credit ms=257`. The Claude API account behind the key has no credit. Nothing in the app needs to change for photos to work; the owner adds credit.

## What is on the plate, and what is usually in the dish

- **What went wrong.** On 28 December 2026 a photo of egg scrambled with ground meat, onion and tomato was read as egg and onion. The live log shows the photo arrived whole and the answer wasn't cut off (4.1 seconds, `stop=end_turn`). The reader had been asked for a dish name and for anything on the rule list. Plain cooked meat is on no rule, so nothing in the answer had room for it.
- **The reader now lists every food it sees, before it names the dish.** Each is sure or not sure. It is told to look at the small pieces mixed through a dish. The words "scrambled" and "egg with meat" are left out of its instructions on purpose: that photo is how the change will be judged, so its answer isn't handed over.
- **The person corrects the list before anything is checked.** A food can be removed, an unsure one settled with Yes or No, and a missed one added with one tap or by name. Added foods count as stated. A food typed but not added is added when the main button is tapped. Cost if wrong: one more thing to read on every meal photo.
- **The rules read the list too, on the phone.** So a food on a care-team list can now be caught in a photo, and the reader is still never told what is on that list.
- **The line about cooking names the food.** With ground meat on the plate it says so and gives the rule's own safer temperatures. The general line stays when no meat or fish was named, because the reader may have missed some.
- **What's usually in a dish.** USDA's own survey recipes come first (public domain, in FoodData Central) and Claude fills the gaps. Only a dish with the same words counts as a match, because the nearest one would be a different dish. What a version with one more word adds is a "sometimes". A food is split out when it goes in after the heat.
- **It never takes a flag away.** "Cooked in" isn't treated as cleared, and the screen says the list is what is common, not what is in this one. A "usually" that a rule is about becomes a question. A "sometimes" is marked and gets its question in one line, without a card, so the list doesn't turn every soup into a warning. No percentages: nothing here could back one up.
- **Rules about amount don't read the list.** A pinch of turmeric or wine cooked into a stew isn't what those rules are about.
- **What is sent where.** USDA gets the words of the dish's name. Claude gets the dish's line and heading, as before. Foods a person adds to a plate go to neither. The name travels in the request's body, so it is in no address and no log.
- **A bug fixed on the way.** Claude's guesses were kept by dish name alone, so on a menu with "Tomato soup" and "Tomato soup - reduced sodium" the plain one got the other's potassium question. They are now kept by the whole line and its heading. A dish whose description is edited still keeps its guesses, as long as no other dish has its name.
- **Checked.** 554 tests, and the flows at 320 and 375 pixels, light and dark, with stand-in answers.
- **Not checked.** The new instructions haven't been tried on the real model, because the key is set for Production only. Whether it now names the meat in that photo is the first thing to look at once this is live. USDA's ingredient names were tidied against three of its real recipes and its published naming; its trial key ran out before more could be read.

**Published on 28 December 2026, and what the live check found.** With a made-up profile, "Tomato soup" and "Tomato soup - reduced sodium" kept their own answers. Nine dishes were then asked about one at a time.

- **USDA turned away four of the eight searches it was sent**, with a 400 page. "Creamy tomato soup" and "Cream of tomato soup" make the same search: the first was refused and the second answered within two minutes, so the refusal is random and not about the dish. The app said it couldn't check and showed Claude's guess. A refusal of that kind is now asked again, up to twice. A rate limit or a refused key never is. Barcode lookups at USDA go through the same code.
- **Some of USDA's names came out badly** ("snack", "chicken as ingredient in recipe"). Those forms are now handled, and are in the tests.
- **"Clam chowder" wasn't found**, because USDA files it under "Soup". A soup is now matched when the dish's name leaves that word out.
- **Claude put cooking notes in a name** ("corn tortillas, fried into strips") and salt and pepper in one. Each is one food now.
- Avgolemono now lists egg. It is listed as cooked in, so it raises no question by itself.

## USDA's recipes, built in

The second live check, later on 28 December 2026, showed that asking again only half worked. USDA's service refuses good searches in bursts: beef stew, tortilla soup and chicken noodle soup were each refused three times within half a minute. So the recipes now ship with the app.

- **What it is.** `public/usda-dishes.json`, made by `scripts/usda-dishes.mjs` from USDA's own survey file (release of 31 October 2024, public domain). It holds dish names, USDA's ids and ingredient names: about 3,500 dishes under 4,600 names, 96 KB to download. The phone fetches it the first time a dish is looked up.
- **What went away.** The live search, its server route, its limits and its demo-key fallback. A dish's name is no longer sent to USDA. Barcode lookups still ask USDA, and still ask again after a refusal.
- **Matching.** Only the same words count as the same dish, in any order. One word matches only a dish that goes by that word: "Lasagna" and "Pho", but not "Bacon" (USDA has a bacon biscuit) or "Tortilla" as a soup. A plain food, whose recipe comes down to oil and salt, gives nothing.
- **"Usually" and "sometimes".** "Usually" is what is in USDA's own version of the dish. Where USDA has only variations, it is what at least 60% of them share, and the card says how many there are. Other versions' additions are "sometimes".
- **A choice in a name is only "sometimes".** USDA has one entry for eggs "with potatoes and/or onions". Read as eggs with onions, it can't say potato is usual.
- **Blends are spelled out.** USDA's "cheese and queso" stands for five cheeses, a quarter of it queso fresco, so enchiladas and quesadillas now say to ask about queso fresco. "Vegetables" in a stew names the potato, carrot, onion and green beans.
- **Words the rules need are kept.** The first build turned "Mung beans, sprouted, raw" into "mung beans", which would have hidden the raw-sprout question for pho and pad thai. Sprouts, deli meats, smoked fish and blue cheese dressing keep their names, and tests hold them there.
- **Checked.** Of 143 everyday dishes, 102 are found (hummus, risotto, lo mein, butter chicken and hot-and-sour soup are among those USDA doesn't have, or not as a recipe). Every one of the 102 lists was read by eye. 144 of the 3,515 dishes raise a question from a "usual" food, nearly all deli meats and bean sprouts.
- **Limits.** These are American survey recipes. USDA's Cobb salad has no blue cheese, its Caesar salad comes without dressing, and its miso soup is made on chicken broth. A list that doesn't name a food is no sign the dish is without it, and the card says so.

**Published on 28 December 2026.** Seven dishes were asked about on the live site, among them the three USDA had refused, and all seven came back with USDA's recipe. A photo of the plate that started the food list was read again, and its meat was named this time. That is one photo, not a measure of how often the reader misses.

**Foods named twice.** USDA and Claude each named some foods, so chili listed "beef" and "ground beef". One food is now listed once, by its fuller name. How it was cut or packed doesn't make it another food; "fresh", "raw", "dried" and "smoked" do. Only meats take a fuller name, because "coconut milk" isn't milk and "peanut butter" isn't butter. A food that a rule is about is never merged into one that rule isn't about, so "sprouts" no longer disappears beside "brussels sprouts". The rules read the full list, before any merging.

## Evidence check on PubMed

On 28 December 2026 the medication rules were checked against published studies, and the two drug labels still unread were read to the end on DailyMed. The owner approved the changes below. No pharmacist or dietitian has reviewed them.

**Labels**

- **Myfortic (mycophenolic acid), label of July 2026.** Same drug as CellCept in another form, for kidney transplants. It says not to take antacids at the same time and gives no number of hours (section 7.1; a magnesium-aluminum antacid lowered the amount absorbed by 37%, section 12.3). It names no food, grapefruit, alcohol or herb. It is now listed with CellCept under "Mycophenolate", and the antacid card says which number of hours belongs to which label.
- **CellCept.** The antacid card's link went to a 2017 copy of the Medication Guide that doesn't give the 2 hours the card quotes. It now goes to Genentech's current label, which does.
- **Olumiant (baricitinib), label of October 2026.** Names no food, grapefruit, alcohol, antacid or herb, and isn't a transplant drug. Nothing to add.

**What the studies changed**

- **Berberine is new.** In a randomized trial of 104 kidney transplant patients, cyclosporine levels ended about 29% higher with it (Wu 2005, PMID 16133554). For tacrolimus there is one case report whose text wasn't available to read (PMID 23765408), and for sirolimus only animal work, so those two cards say a trial hasn't tested the two together. A 2026 review puts all three in its "avoid" group, two of them by reasoning and not by data (PMID 42653808). Shown as "Ask your team". Everolimus isn't covered: nothing read names it.
- **Pomelo now covers cyclosporine.** A glass raised exposure by about 19% in 12 healthy volunteers (Grenier 2006, PMID 16513449). The tacrolimus card gained the published case (PMID 12698101).
- **CBD with tacrolimus is worded more strongly.** Exposure rose 3.1-fold in 12 healthy volunteers at 5 mg/kg twice a day, a prescription-size dose (PMID 39601108, an interim analysis). It stays a "check", because the label says to watch the level and consider a lower dose, not to avoid it. The card says the study didn't test smaller amounts.
- "Ask your team" now also means a rule that rests on a published study alone.

**What the studies backed or didn't**

- **Schisandra, tacrolimus: backed.** Eleven studies pooled show it raises the level (PMID 38150711). In China it is given on purpose for that, with monitoring.
- **Pomegranate: weak.** No effect on cyclosporine in 14 volunteers (PMID 31924158). It stays "Ask your team" because the hospital sheets name it.
- **Seville orange: mixed.** No effect on cyclosporine (PMID 10096255), a clear one on another drug broken down the same way (PMID 11180034).
- **Clementine: weak.** One patient eating large amounts had a high tacrolimus level (PMID 27890698); two follow-up experiments showed no clear effect (PMID 30905614).
- **Star fruit: laboratory only** (PMID 15155547).
- **Cranberry juice stays unflagged:** a glass did nothing to cyclosporine (PMID 16513449). One case report has cranberry extract capsules lowering tacrolimus (PMID 27335715).

**Left for a pharmacist, not built**

- Purple grape juice and red wine taken with cyclosporine lowered it, by about 30% for the juice (PMIDs 20303792, 11719733). It is about timing, and grape juice is in a great many products.
- The fiber supplement calcium polycarbophil halved mycophenolate absorption in 6 men (PMID 12412828). Iron: one small study found a large drop and two later ones, one in transplant patients, found none (PMIDs 11180021, 16995871, 14742982).
- CBD with cyclosporine: one case report (PMID 38212169).
- Heavy green tea drinking with tacrolimus: case reports (PMID 42226872).

**Accessibility.** BrowserStack's scan gave the site 92 of 100, but as a first-time visitor it saw only the welcome screen. The open-source axe checker was run on eight screens, light and dark. The one real fault was two sets of buttons whose spoken name didn't hold the words printed on them, which stops voice control finding them. Both are fixed. The header's white text on blue measures 6.1 to 1 (4.5 is the minimum).

## Sharper photos, and a second one

Built on 28 December 2026, after the owner asked what else would make photo reading more accurate.

**Sharper.** The app shrank every photo to 1,600 px on its long side. The photo model reads up to 2,576 px, or 4,784 blocks of 28 by 28 px, whichever comes first (Anthropic's vision documentation). A photo is now sent at that size: 2,212 by 1,659 px for a usual phone photo, 1.9 times the detail. A photo smaller than that is sent as it is.

- A photo that comes out too heavy to send is saved more tightly first and made smaller only after that. The most one may weigh went from 4,000,000 characters to 1,950,000, so that two fit in one request under the host's 4.5 MB limit. A test photo of pure noise, the worst case there is, fits at full size.
- Cost if wrong: a slower upload on a weak signal. The one real photo in the log weighed about 0.7 million characters at the old size, so one like it should come to about 1.3 million.

**A second photo.** Under "Did it miss anything?" a plate now has "Add a second photo", from another angle or after stirring. Both photos go to Claude in one call.

- Why: in one study on the Nutrition5k photos, five of the models tested found about 8 to 10% more of the real ingredients with extra views of the same meal than with one, with the biggest step from the second view, and with slightly more wrong ones. At least one model got worse, and two were inconsistent. A wrong food can be taken off with one tap; a missed one can't be seen. Source: Wang and others, "A comparative study of vision-language models for food ingredient recognition and nutrient estimation". This app's model wasn't in it.
- **It only adds.** A food from the first photo stays even when the second read leaves it out. Whatever the person settled, added, took off or typed is kept, including edits made while the second photo was being read.
- One food described two ways becomes one row under the fuller name, but only where the extra words say how it is cut or cooked. "Meat" and "browned ground meat" are one row. "Milk" and "coconut milk" stay two.
- The dish takes the second read's name unless the person typed or confirmed one, or the second read is a guess and the first wasn't.
- If the photos don't show the same meal, Claude says so and the second isn't used. After any failure the message ends "The list from your first photo is still below."
- The first photo is held in the page's memory, on the phone, until another photo is read or the page closes. It is not saved.
- Two is the most. Labels and menus have no second photo.
- The log line says `photos=2` and nothing else new. It counts as one read against the limits. Two photos cost about a third of a cent at most: about 12,000 tokens in at $0.10 a million and up to 4,000 out at $0.50 a million.

**Checks.** 51 test files, 596 tests. In a browser at 375 and 320 px wide, light and dark, with stand-in answers and no real key: the size sent, a second photo that failed, one of something else, a list edited while the photo was out, and a late answer after moving on to a product.

**Not checked.** Whether either change makes this app's reader more accurate. The key is set for Production only, so no real photo was read. The owner is running the same plates before and after.

## Goat cheese isn't goat

Found on 28 December 2026 while looking into a photo of a green salad that wasn't read well. Under "A photo can't show", the app asks whether meat or fish on the plate is cooked through. It looked for animal words anywhere in a food's name, so goat cheese was asked about as goat, with the meat temperatures. Oyster mushrooms, crab apples, lamb's lettuce and celery ribs had the same fault. Those names are now taken out before the animal words are looked for, so "ham and goat cheese" is still asked about for its ham. The line about whether cheese is pasteurized is unchanged and still shows. No flag came from this, only the line under the result.

## Raw cheddar, and a coating on the food

Built on 28 December 2026, from the same salad photo and its recipe.

- **A missed "avoid".** "Raw milk cheese" was flagged as unpasteurized and "raw goat cheese", "raw cheddar" and "raw gouda" were not. Labels and menus often leave the word milk out. 25 such names are added to the unpasteurized rule. "Raw cashew cheese" has no milk and isn't flagged by it, and neither is a dish with something raw next to a cheese ("raw kale, goat cheese").
- **What the reader says about a coating.** It is told to say that a food is seasoned, glazed or rubbed when that shows, and to list chopped herbs, seeds and thin slices. It is told never to name the spices, the mix or a cuisine from how a food looks: ground spices of the same color can't be told apart in a photo, and a guess would read as a fact. "Roasted" and "spiced roasted" are one row when a second photo says it differently.
- Not checked: the new instructions haven't been tried on the real model.
- A recipe pasted into "Menu or dish" is read as one dish to a line, so an 18-line recipe becomes 18 results. The Product tab's ingredients box reads it as one. Nothing is missed either way.

## A Caesar the photo couldn't name

Built on 28 December 2026. A photo of a "Japanese Caesar" was read well: all seven foods in it were listed. It was named "Butter lettuce salad with radishes and seaweed", which is what it looks like. The app knows Caesar dressing is often made with raw egg, but it knows it by the word Caesar, so that question went unasked. Only the general line about raw egg was left, second in a list of four.

- **A creamy dressing or sauce on the plate is now asked about by name**, first in the list, with CDC's safer choice (pasteurized eggs). It is a line and not a flag, because a photo can't show what is in a dressing and many are made with bottled mayonnaise. It shows even while the reader is only guessing at the dressing. A vinaigrette, a tomato or soy sauce, and anything vegan or egg-free keep the general line.
- **Lines about a food on this plate come before the general ones.**
- **Fewer needless questions.** Four of the seven foods were shown as "Could be", and all four were right. The reader is told to use one plain name when the look-alikes are the same kind of food, and to keep the question for when they aren't. Not tried on the real model.
- Typing the dish's real name still raises more than any photo can. The name box is there for that.

## 250 web photos through the live site (28 December 2026)

**Why.** Until now the photo reader had been tried on a handful of plates. This ran 250 openly licensed food photos from Wikimedia Commons through the live site, one at a time, sized the way the app sizes a phone photo. The photos aren't kept in this repo.

**How it was scored.** For each photo, the risky foods on it and the plain foods anyone could see were written down before any photo was read. Nine of those answers were corrected afterwards, each because the photo's own title or a closer look settled it (watermelon taken for grapefruit, herb butter taken for blue cheese, a beer nobody had written down) or because a rule leaves the food out on purpose (pickled ginger). The profile had every medication on. About 180 of the photos held at least one risky food and 70 held none.

**What it found.**

- All 250 were read. None failed.
- 192 risky foods were in view or in the dish by name. 182 got a card (two of those, feta and mozzarella, the wrong card), 5 got a line that names the food, 3 got only a general line, and 2 got nothing: a banh mi whose filling is out of sight, and queso fresco inside a burrito.
- The reader names dishes well. Where it and the answer key disagreed, it was right more often than the key.
- The faults were nearly all in this app's own code, or in the reader tying a food it had named correctly to the wrong rule.

**What was wrong, and what changed.**

1. *Safer cheeses shown as Avoid.* The reader tied feta, mozzarella and cottage cheese to queso fresco, and cream cheese to soft cheese. CDC lists all four as safer when pasteurized. The reader's tie is now held against the food's own name (`lib/food-words.ts`), and those cheeses get a line asking about the milk.
2. *A cheese nobody could name got no question.* "Crumbled white cheese" was asked about only when the reader happened to tie it to a rule. It now gets a line of its own.
3. *Pink meat got only a small line.* A steak read as "pink inside" had no card. Raw, rare, or pink ground meat or poultry now shows as seen. A pink whole cut is a question, because CDC's 145°F for a steak can still be pink.
4. *A plain cooked patty shown as Avoid.* A tie to the raw meat rule now needs the food's name to say raw, rare or pink to count as seen.
5. *Words inside other words.* "Watermelon radish" raised cut melon, "pepper specks" raised speck (a cured ham), and "grapefruit salad" was taken for a fruit salad.
6. *A fried chicken burger was asked about as a burger cooked to medium.* Chicken, turkey and fish burgers no longer are.
7. *Guesses about the recipe that didn't say what the rule says.* Ground meat as "the usual filling", an egg the reader itself called baked, and wine cooked into mussels no longer raise raw meat, raw egg and alcohol.
8. *A closed sandwich or wrap.* When no filling was seen, a line says so and suggests a second photo with it open.
9. *Fish names.* Herring, mackerel, eel, snapper and a dozen more now count as fish in the "cooked through" line.

Scored again on the same saved answers, 191 of the 192 have a card or a line that names them, and photos with a wrong or needless card fell from 31 to 16. That is a check that the fixes do what they say, not a measure of how the app does on photos it hasn't met.

**Left alone on purpose.** "Could be sprouts" on microgreens and pea shoots (four photos, none with sprouts): the question is cheap and a missed sprout isn't. Bean sprouts asked about on pho and bibimbap that show none, because they often come on the side. USDA's seafood paella lists salami. Paneer in a curry is asked about when the reader calls it only "cheese chunks".

**What this doesn't show.** These are mostly well-lit photos of restaurant and home plates taken by people who meant to publish them. A phone photo of a half-eaten dinner is harder. Web photos also come with well-known dish names. No clinician has reviewed the rules or these results.

**The limits.** The site's photo limits were raised to 300 an hour and 500 a day while the photos ran, and put back to 20 and 200 straight afterwards.

## 150 phone photos through the live site (29 December 2026)

**Why.** The 250 web photos were well lit and taken to be published. This ran 150 photos from USDA's SNAPMe study through the live site: 80 plates photographed before eating, 40 after eating, and 30 ingredient labels. Study participants took them on their own phones and kept a written food record alongside. The set is licensed CC BY-SA 4.0 for testing, not for training, and none of it is kept here. Eleven photos that showed a hand or a lap were swapped for others before the run.

**How it was scored.** The answer key came from each photo's food record and a look at the photo, and it was written and fingerprinted before any photo was read. Three rows were corrected afterwards: a fried egg whose yolk was in fact running (the app was right and the key wasn't), a tea whose tag reads "Tulsi" (allowed at first, then counted against the app once the hospital sheet was checked), and a misspelt check word.

**What it found.**

- All 150 were read, in 4 seconds at the median. 130 of the photos are only 800 pixels on the long side, so a phone sends more detail than this test did.
- Plates before eating: 39 risky foods were in view. 34 got a card, a question or a line that names them. Raw salmon under spicy mayonnaise got only the standing "cooked through" line. Four got nothing: three whole tangerines were answered "not food", and red wine in a stoneware mug came back with no name.
- 70 of the 80 plates were right throughout. Four more had a needless question and one had a wrong card.
- The 15 dim photos did no worse than the rest (13 right).
- Ten risky foods were in the record but out of sight. Five were flagged or asked about anyway. Five got nothing specific: blue cheese dressing three times, ham under a bun, and tuna salad inside a wrap.
- Labels: all 30 were read as labels. The 28 ingredient lists matched every spot check, three with tiny print among them, and the two photos with no ingredient list said so. Both potassium chloride labels were flagged, one printed as "potassium salt" and one photographed sideways. No needless cards.
- Empty plates: of 32, six were answered "not food", 19 came back with no dish name, and seven got a dish name guessed from what was left. One of those seven was asked about raw egg.

**What was wrong, and what changed.**

1. *The reader's own link stood in for a published list.* A tea bag tagged "Tulsi Green" was shown as a herbal product on a transplant center's avoid list. The sheet doesn't name tulsi; the reader filed it there. Three rules rest on a list of named products: the hospital sheet's herbal products, the kidney foundation's herbs and teas, and the sheet's four juices. They are now marked `listed`, and a link the reader or a recipe guess makes to one counts only when the food's name, or the guess's reason, holds a word from that list. The list's own words still find chamomile, ginseng, peppermint tea and noni wherever they appear.
2. *One food on its own wasn't food.* The reader was asked for "a plate, bowl, glass, tray or container of prepared food or drink", so a whole tangerine on a table was none of those and its rule never saw it. The reader is now told that one food or drink on its own counts, such as a whole fruit, and that a whole tangerine and a small orange are look-alikes to be unsure about.
3. *A dish guessed from crumbs.* An empty plate now has its own answer and its own line on screen: "That looks like an empty plate, bowl or glass. Take the photo before the food is eaten, or type it in." The reader is told to give that answer. Where it describes residue, crumbs or a smear anyway, and nothing else on the plate is a food it was sure of, the app's own code calls the plate empty, unless the reader is sure of the dish.

**Checked how.** The tests are built from what the reader really answered. All 400 saved answers, 150 from this run and 250 from the web photos, were sent through the old code and the new. Fourteen changed and all fourteen were meant to: the tulsi card is gone, and 13 empty plates now say so, the one with the raw-egg question among them. None of the 250 web answers changed, and no plate with food on it became "empty". The two changes to the reader's instructions, for whole fruit and for empty plates, can't be shown this way. Only reading photos on the live site can show those. They were read there later the same day, 19 photos within the normal limits: all three tangerines are now named as a guess to confirm, five of the seven empty plates that had been given a dish name now say empty (the other two hold avocado scraps, and a blurred bowl), and the red wine in a mug is named. "Red wine" is one of the instruction's own examples, so seven other drinks and a small serving were read too: none was called red wine, and the serving wasn't called empty. No red juice was among them.

**Left alone on purpose.** A single food the reader isn't sure of, such as "pink citrus segments" tied to grapefruit, stays a question: "could this be grapefruit?" is the one worth asking. Raw fish that can't be told from cooked in a mixed bowl still gets only the standing line. Cottage cheese described as "soft white cheese" is still asked about. A kombucha label that says it holds naturally occurring alcohol raised nothing; the labels behind the alcohol rule are about drinking alcohol, so that is a question for a pharmacist. Nothing here reaches a food that is hidden inside a dish.

**What this doesn't show.** Eighty plates is a small set. These are study photos: taken from above, with a marker card on the table, mostly of home meals in the United States, and most of them small. No clinician reviewed the answer key.

## A USDA recipe by the main part of a dish's name (29 December 2026)

**Why.** Since the reader was told to put the foods it saw into the dish's name, most names have more in them than USDA's: "Eggs Benedict with ham and tomatoes" beside "Egg, Benedict". Only 23 of the 250 web photos found a recipe.

**What changed.** The full name is still tried first. When USDA has nothing under it, the name is cut before "with", "w/" or "on", and the longest part USDA knows is used. The screen says what the recipe leaves out: "It doesn't cover "with ham and tomatoes"." It all happens on the phone, as before, so the name goes nowhere.

**Where it is passed over.**

- *Never cut at "and".* "Cheese and cured meat slices" would become plain cheese.
- *Another meat, or a stand-in.* "Burger with grilled chicken patty" cut to "Burger" would have shown USDA's ground beef recipe. When the rest of the name is built on a meat, fish or plant stand-in that the recipe doesn't use, and the recipe does use another, there is no recipe. Bacon, ham and sausage don't count as a swap, because they are as often added on top. Neither does a meat added to a dish that has none.
- *A plain food, or some other dish.* USDA files "Steak" as beef or pork, "Bun" as a hamburger, "Crisp" as an apple crisp. Eleven such words are never what a longer name is cut down to. Asked for by themselves they behave as before.
- *"With no".* It says something was left off.

**Checked how.** On the saved answers, 61 of the 250 web photos now find a recipe (23 before) and 27 of the 89 phone photos that have a dish name (14 before). Each new match was read by eye. No card and no "can't show" line changed on any of them; one card gives USDA's recipe as its reason instead of Claude's guess. Three names were passed over for another meat: Eggs Benedict with smoked salmon, Eggs Benedict with pulled pork, and Pad thai with shrimp.

**What this doesn't do.** It doesn't make the photo reading better. It fills in "What's probably in it" more often. Three in four web dishes still have no USDA recipe.

## Barcode and Photo as two tabs (29 December 2026)

**Why.** The owner's ask: separate scanning a barcode from taking a photo, because the page was "just a long scroll". It was. On a 393 by 852 phone an idle page was 1,867 pixels tall, a little over two screens, and 936 of those were the typing form. The two buttons were a small part of it, so splitting only the buttons would have changed little.

**What changed.**

- A bar fixed at the foot of the screen has two tabs, Barcode and Photo. It stays in reach however long a result runs.
- Each tab has one big button. Barcode also has "Photograph the label", for when a barcode isn't found.
- "Type it in" is folded away on both tabs, a product on one and a menu or a dish on the other, so the switch inside it is gone. It sits above the result now, so a result that appears while someone types never pushes the box they are typing in.
- Nothing is shown under Results until there is a result. The safety notice is on both tabs at all times.
- Each result has a way back into the form: "Fix the name or ingredients", or "Fix the list" for a menu.
- Each tab keeps its own result and its place on the page. Before, scanning a barcode threw away the plate.

**Where an answer goes.** What was photographed decides. A label lands on Barcode, and a plate or a menu on Photo. When that isn't the tab the photo was taken on, the tab changes and a line says why: "That was a food label, so it's here under Barcode." Someone who has gone to the other tab while a photo was being read is not pulled back. A line there says "Your answer is ready under Photo."

**Height, before and after, on that phone.** Idle: 1,867 to 852, which is one screen. After a photo of a plate: 3,526 to 2,591.

**The trade-off.** On 28 December the two choices were put side by side so that nobody had to find out which camera did what. With tabs, the photo button is one tap away. The two names are always on screen, and the barcode camera still offers a photo. The app opens on Barcode.

**Checked how.** In a browser at 393, 375, 320 and 1,200 pixels wide, light and dark, with stand-in answers: both tabs, every kind of photo from either tab, switching during a read, the camera over the bar, the first visit, the keyboard, and photo reading off. Not checked on a real iPhone, where Safari has a bar of its own at the foot of the screen.

## The same Caesar again: a card for the dressing (29 December 2026)

**What went wrong.** The owner took the "Japanese Caesar" photo again and it was still wrong. The fix of 28 December had only moved the raw egg question to the top of the list of things a photo can't show. No read of this photo ever raised a card. Three fresh reads on the live site showed two causes. All three named it a butter lettuce salad, which is what it looks like: there is no romaine, parmesan or crouton in it. And one of the three missed the bowl of dressing at the edge of the photo, which left only the general line.

**What changed.**

1. *A creamy dressing on a leafy salad gets a card that asks.* It says what was seen, that Caesar dressing and homemade mayonnaise are often made with raw egg yolk, and that a photo can't show whether this one is. It is "Ask", never "Avoid". The app's own words decide this and not the reader. The dish has to be called a salad, leaves have to be on the plate, and the dressing has to be named as creamy, mayonnaise, aioli or Caesar.
2. *When no dressing was seen* but the reader says this salad usually has a creamy one, the same question is asked and marked as Claude's read.
3. *The reader is told to look for small bowls, cups and ramekins,* the ones at the edge of the photo included, and to say whether a dressing looks creamy or clear.

**Kept narrow on purpose.** Macaroni, potato, egg and tuna salads, coleslaw, poke bowls and burgers get no new card, and neither does a vinaigrette or a creamy dressing that is vegan or made with yogurt or tahini. They keep the line they had.

**Checked how.** All three saved answers to this photo now raise the card. On the 339 saved photos with a dish name, five others gain one: two whose answer key lists a raw egg risk (one of them a real chicken Caesar that was read as a grilled chicken salad), a Cobb, and two plates of salmon with a side salad and a creamy dip or dressing. No card was lost. The new instruction about side bowls can only be shown by reading photos on the live site.

**What this doesn't do.** It doesn't name the dish. A photo that looks like a butter lettuce salad will go on being called one. Typing the real name still raises more.

## Second Beet: the app opens on a kitchen fridge (29 December 2026)

*Superseded by the next section. Never published.*

The app has a name, Second Beet, and a look nearly everyone knows. It opens on a closed fridge with the name in magnets. The
design note is in `docs/superpowers/specs/2026-12-29-second-beet-fridge-design.md`. No rule, message about risk, route or
saved format changed. What was decided while building it:

- **The answer is a banner.** One food gets a full-width band: a shape, a word and a color. Red is Avoid, amber is Ask or
  check first, and gray is everything that isn't a warning, including a food that wasn't checked. "No flags found" has "No
  flags never means safe" directly under it. A menu with several dishes has no one answer, so it keeps a label on each dish.
- **A plate still never ends as No flags found.** With nothing flagged its banner says "Can't tell from a photo".
- **A possible recall outranks No flags found.** The band says "Possible recall" in its place, and sits above Avoid.
- **A failed read can't borrow the last answer.** With a banner this large, an old one under "couldn't read that" could be
  taken for the new food's. It is now headed "This is your last answer", under the way to try again.
- **The food in the picture isn't the food someone saved.** The tags sit on the shelf edges in order of what matters, nine at
  most, and the words under them say how many more are in the list.
- **The doors are a link.** They work before the pictures or the script have loaded. The moving pictures load once the page is
  idle, and never with data saving or reduced motion on.
- **Back goes to the fridge.** The answer screen has its own address, `#answer`, which holds nothing about the food. Going
  back stops whatever was being read. An address left over from an earlier visit opens the fridge.
- **A barcode lookup can be cancelled.** An answer that comes in after that is ignored.
- **The answer comes first in the page as well as on the screen,** so a screen reader or a keyboard reaches it before the
  typing form. While someone types, the form stays on top, so the box never moves.
- **Colors.** Teal is only on the fridge. On the paper everything but the flags is black, white or gray.
- **The font is Atkinson Hyperlegible,** drawn for readers with low vision. It comes from Google like the last one did.

Checked in Chrome at six sizes from 320 by 568 to 1280 by 860, light and dark, with stand-in answers: every control, each way
a read can fail or be stopped, first visit, photo reading off, reduced motion, and an accessibility scan of nine screens with
nothing found. Not yet tried on a real phone, and not in Safari.

The dressing card from the section above was read five times on the live site after it was published. It came up five times.

## Bitemized: every screen is a receipt (29 December 2026)

Replaces the fridge in the section above, which was built on a branch and never published. Asked for by the owner after
trying it: Barcode and Photo left the kitchen, and the food in the picture could never be the person's own. The design is
in `docs/superpowers/specs/2026-12-29-receipt-design.md`.

- **One machine at the foot of the screen, and every screen is paper from it.** Home, the camera, a photo being read, the answer, typing, saved foods, the first questions and the rules all use `components/Till.tsx`. Cost if wrong: the machine takes 30 to 40 percent of a small phone, so less paper is in view at once.
- **The person's own photo prints as dots while it is read, and sits beside the food's name on the answer.** It is made on the phone from the photo already there, and is gone when the page is. A looked-up barcode prints as its real bars. Cost if wrong: on a phone that can't open the picture, the read goes on without it.
- **The answer's word is on the paper from the first moment.** The top of the paper comes out first, and it is the answer. The stamp lands beside a word that is already printed. Cost if wrong: a stamp that covers a word would hide an answer, so the word keeps a clear space.
- **Only a flag is stamped. "No flags found" is gray and printed plainly,** with "No flags never means safe" right under it. The sound is the same for every flag. Cost if wrong: anything that felt like a pass would be the worst mistake this app could make.
- **A read that fails gets its own paper, "No answer yet".** The last answer is never left on screen for the new food. It is one tap away under "Last answer". Replaces the fridge's "This is your last answer." line.
- **The tabs are gone.** The app works out what was photographed, so nobody has to choose. Typing is one screen with three choices, and a barcode number has a place of its own, so each screen has one main button.
- **Cancel goes to the first screen, and an answer that comes after it is ignored.** The phone's Back does the same. Cost if wrong: someone who cancels by mistake takes the photo again.
- **Flagged ingredients are marked on the printed list, with their word. Long lists fold, and a flagged line never folds away.**
- **Lavender and violet, with red and amber only for flags.** A recall list that couldn't be read used to have an amber edge. It is a dashed black one now, because it isn't a warning about the food.
- **Sound is made by the page, starts only after a tap, and one button turns it off for good.** No sound files. Vibration works on Android. Safari on an iPhone doesn't offer it to web pages, and the known workaround stopped working, so nothing was built on it.
- **The two typefaces are served from this site** (Atkinson Hyperlegible Next and Mono, open license, 50 KB together). Every visit used to ask Google for them. Settles the font item from Task 1.
- **The name is written in one file, `lib/brand.ts`,** with a test that finds it anywhere else. Web searches and a domain lookup on 29 December found no app or trademark called Bitemized. That isn't a legal search. Cost if wrong: one edit and a new icon.
- **A page that breaks says so.** `app/error.tsx` prints "Something broke. There is no answer for that food." instead of the browser's blank page. It sends and logs nothing, because an error can hold the name of a food.
- **Found while testing:** the plate question crashed the page, because the answer asked for a menu's first dish when there was none (now a test), and a food's name collapsed to nothing on one screen (the walk-through now measures headings).
- **Not tested:** a real phone, Safari, and a photo read by Claude on the test link, where the key isn't set.

## Transplant Food Scan: one colored band, no theme

29 December 2026, on the branch `clear-sky`. Asked for by the owner after the fridge and the receipt: no theme, a clean
colorway, simple and professional, and enjoyable to use. He picked "Clear Sky" from four colorways drawn on the same two screens.

- **The name is Transplant Food Scan.** It is in `lib/brand.ts` and nowhere else in the app, and a test checks that. Cost if wrong: one edit.
- **The answer is one card: its color on top, then the food's photo and name.** Red, yellow or gray. The answer used to be a small tag
  beside the food's name, and a review of the live app found it was the last thing people saw. The first build turned the whole top band
  into the answer's color. The owner found it odd that those pages lost the app's own colors, saw three versions, and picked this one
  with the peach kept in. Cost if wrong: the warning color covers less of the screen, about 13 in every 100 parts of it in the drawing
  against 22 before. The words, the shape and the card's top were made larger to make up for some of it.
- **The band at the top is the same on every screen.** It glides to a new height from one screen to the next, and the answer's color
  sweeps across its card along the band's slant.
- **Red and yellow are used for flags and nothing else, and there is no green.** Blue carries everything the app says about itself. Four colorways were compared, and the green one was turned down because green beside a food reads as "fine to eat".
- **The colors became periwinkle and peach the same day, and the dark version was taken out.** The owner opened the test link on a phone
  set to dark, saw mostly dark blue and called it a little sad. Everyone now gets one bright look. Cost if wrong: it is brighter at night,
  and a night version is one block of colors to put back. He saw fourteen versions of the first screen and picked periwinkle and peach
  because it felt more calming. Peach is the header's slant, the photo button, the scan line and the setup numbers. An all-coral header was tried and turned
  down because it looked like Avoid. The gray of "No flags found" has almost no blue in it, so it can't be taken for the app's own color.
- **No claim is made that the colors make anyone happy.** Studies show which colors people link with joy or rate as pleasant, and they
  disagree about yellow.
- **"No flags found" is gray with a plain bar, and "No flags never means safe" sits right under it on the card.** It gets no movement and no buzz.
  A flag's shape settles into place with one short buzz, the same for every flag.
- **A menu's answer is the worst thing on it:** "2 dishes to avoid", then "3 dishes to ask about". With no flags it says so only when every
  dish was checked past its name. Otherwise it says "No flags found on 1 of 2". Rules are in `lib/menu-answer.ts`.
- **A possible recall is the first answer on the card, and its details now come before the flags.** They used to be further down.
- **Both ways to check a food are round buttons on the first screen,** with what each is for under it. A tap on either gives under the
  finger and springs back.
- **One frame for everything the camera sees.** The barcode camera has it, then the bars that were read appear in it, then a photo while it
  is read. The steps beside a read are real ones: getting the photo ready, reading it, the answer. There is no bar that fills up, because
  nobody knows how long a read will take. "Most photos take a few seconds" comes from the 150 photo test, where the middle read took 4.
- **Details are a tap away:** the source, the label's list, what is probably in a dish, what a recall check covers. The label's list starts
  open when there is no flag to read first. A question about a "sometimes" ingredient stays in view, because it has no card of its own.
- **The person's own photo is beside the answer, in color.** The copy is made on the phone and is gone when the page is closed.
- **One sound: a short beep when a barcode is read,** so nobody has to watch the screen while lining up a package. No sound for an answer.
  The button that turns it off is on the scan screen, and what was chosen is kept.
- **All movement and vibration stop with reduced motion on.** The words of an answer are on screen from the first moment either way.
- **On a small page, or one zoomed to twice its size, the foot stops following the scroll,** so it can't cover what is being read.
- **Gone:** the paper, the tear, the stamp, the print sound, the typewriter face and the black-dot photo. One typeface is left.
- **Unchanged:** the rules, their sources, what is sent and to whom, and what is kept on the phone.
- **Found while testing:** the food's name was hidden behind the top band on every answer, and the walk through the screens didn't notice. It
  now checks that nothing sits on top of a heading. "Avoid" was cut off with the page at twice its size. Both fixed.
- **Not tested:** a real phone, Safari, the beep and the buzz themselves, and a photo read by Claude on the test link, where the key isn't set.

**Published on 29 December 2026.** `main` went from `390be51` to `abcb0db` by fast-forward, after a fresh run of the 753 tests, the build, the type check
and the linter on that commit. Checked on the live address in a cloud browser at 500 px wide: the first screen with an earlier visit's medicines still
chosen, a real barcode looked up and answered, the saved foods and the rules page. USDA's recall list couldn't be read from that browser, and the answer
said so. Not checked there: a photo read in the new look, and a phone. To go back, redeploy the production deployment of `390be51`.

## Deferred items

Small things found in review or live testing and left for later.

- Cache ages can reach twice the stated time (recalls 2 h, CDC and products 48 h) because a stale answer is served while a fresh one loads.
- Barcodes get no check-digit test, and a short UPC-E code from the camera is looked up unexpanded; both end in an honest "not in Open Food Facts".
- A passcode with a non-Latin-1 character makes the request throw and the prompt doesn't come back.
- The anthropic-version header value is pinned by its own test; confirm on the first live photo read.
- FDA links go to the general recalls page; the hit shows the recall number and lot codes instead of a per-record link.
- A hit whose FDA record says "None" for lot codes shows "Lot codes: None".
- The GitHub repo's default branch is the dated working branch because it was pushed first.
- The product route still doesn't log why it failed. Recalls, outbreaks and the two Claude routes now do.
- From the Texas Children's sheet, still not flagged: its named sodas by brand, "citrus-flavored beverages" in general, and ginger and garlic as supplements (garlic is in too many foods to match by word).
- A drink whose label says only "natural flavors" shows "No flags found". It should say the label can't settle it.
- Open Food Facts allows 15 product lookups a minute from one address, and this server makes them for every visitor. Answers are kept for 24 hours, but a busy day could still hit the limit; the result would read as an outage.
- A barcode that is in none of the three services now costs up to four calls before the phone hears "not found".
- Still unused free sources: DailyMed label history (to date each medication rule), RxNorm brand names (built into the app, not looked up live), MedlinePlus pages, and USDA FoodKeeper storage times.
- Schisandra for cyclosporine and sirolimus: "Avoid" with a handout as its only visible source. See "Left as it was" above.
- The label-review sheet still lists the methotrexate and upadacitinib rows as built; both rules were removed with the shorter medication list.
- The miss test still lacks the fifteen USDA label searches the demo key's rate limit stopped; run them with a real key and add the results as a new fresh set.
- Turmeric and ginger now fire only as a main ingredient. Have a transplant pharmacist confirm that line, or move it.
- Six reviewer calls from the first sets are still open; see "Reviewer calls settled". Sets D, E and F added 39 more calls left to a reviewer; the report lists them.
- A heading two levels up is used only when the photo reader returns both levels ("Raw Bar > Oysters"). Six oysters in set E, listed under "East Coast" and "West Coast", are recorded misses for that reason.
- A heading is read from a photo by Claude, and no menu photo has been read yet. Check the headings on the first real one.
- Bare "Red" and "White" headings are read as wine. A pizzeria that heads its pies that way would get an alcohol question on each pie, for someone on Envarsus XR or Astagraf XL.
- A wine or beer list whose headings name neither ("Tuscany", a brewery's name) still misses the lines that hold no drink word.
- My kitchen's last recall answer isn't stored. Keeping it on the phone would let the list show an earlier match after a reload with no connection.
- The phone downloads USDA's list again after every reload. Keeping the trimmed list on the phone for its hour would save about 1 MB each time.
- A single product's recall check still puts the brand and name in the request's address, where a hosting log can record them. My kitchen sends them in the body. Move the single check to the body too.
- A saved item doesn't record where its ingredient list came from, so the list can't show Open Food Facts' or USDA's caution beside it.
- On an iPhone, check whether the saved list and the saved answers survive a week without a visit, in Safari and from the Home Screen.
- USDA refuses the server every time, and the server asks again on every recall request. With a saved list that is one refused request each time the app opens, and one more for every list change while USDA can't be read from the phone either: seven in three minutes during the live check. Have the server remember the refusal for an hour and skip asking.
- A product's own recall line says "Recall lists haven't been checked for this product yet" even when the kitchen check has already found a match for that same product. Show the kitchen's answer there.
- The photo model's settings are untouched: it reasons before answering, at medium effort, inside a 4,000-token allowance. Read the `[read]` log lines from the first real photo reads, then decide whether to lower the effort or turn the reasoning off. A long menu is the case most likely to be cut off.
- The passcode is asked for after the photo has been taken. Someone without it finds out only then. Ask before the camera opens.
- Photo reading can't be tried on a branch's test link, because the key and the passcode are set for Production only. Setting them for Preview as well is the owner's choice.
- A very large photo is opened at full size before it is shrunk. On a phone short of memory that can reload the page, and the photo is lost. Ask the browser to shrink it while opening, where it can.
- On some phones the page is reloaded while the phone's camera is open, and comes back without the photo. Nothing in the app can see that happen.
- On a site with photo reading off, the photo choice shows for a moment before the status check answers, and then goes. Send the answer with the page.
- The passcode is off. Turn it back on, or give each tester their own way in, before the address is shared beyond family.
- USDA's dressings are left out of its salads ("no dressing"), so a Caesar salad's list doesn't mention raw egg. Claude's list may. Consider saying "without its dressing" on those cards.
- When USDA couldn't be checked for a dish, offer to try again without asking Claude a second time.
- Keep a small private set of real meal photos with what was truly in each, and run every change to the reader's instructions against it. They stay out of this repo.
- Two foods the person confirmed aren't added to the dish's name, so the card's title can still leave out the meat that the list under it shows.
- The app icon is a fork whose tines are the bars of a barcode. It is a stand-in until there is a logo.
- Try the fridge in Safari on an iPhone: the swing, the height with the browser's bars out, and the Back swipe.
- A food's place on the shelves is only an order. Letting someone move a tag would make the fridge more theirs.

### The site says "AI", not a brand (30 December 2026)

The owner asked for every mention of the AI's brand name to come off the site. It is gone from the words on every screen, the error messages, the short codes an answer carries, and every file a phone downloads. A test in `tests/page-order.test.ts` keeps it that way. The server files that make the call, and these notes, still use the real name.

- The site still says that an outside AI service reads a photo. People should know that before they take one, and the provider's usage policy asks for it where AI is used for health-type advice.
- The privacy line used to say photos "aren't stored". The app doesn't keep them, but the AI service can hold what it is sent for up to 30 days, or longer when its safety rules or the law need it. The line now says "This app doesn't keep them", and "How it decides" gives the 30 days.

### Four fixes from a stranger's test of the live site (30 December 2026)

A tester's written report covered two risky meals and several products. Each claim was run through the app's own code first. Four were real and are fixed and live. The rules, their levels and their sources did not change.

- **A pink burger.** The reader called a cut burger a "dark purple patty", which no rule read as meat that isn't cooked. Red or purple inside now counts as pink does. A patty that is itself red or purple is a question and never more, because raw beef can be purple and so can beets. A burger named for a plant is left out; a pink beet burger used to say Avoid.
- **A grapefruit drink.** A cocktail with a grapefruit wedge was read as a "drink with orange slice". A pink drink, or an unnamed drink with a slice of orange or citrus on it, now asks whether there is grapefruit in it, for a medicine with a grapefruit rule. Flagging every citrus was suggested and turned down: too many false alarms, and people stop reading them. A drink that says what it is, lemon and lime, mandarins, and an orange slice somebody has settled are all left alone.
- **CDC's notices.** Only the dish's name was held against them, never the foods seen on the plate. Now every food seen or added is. "Sprouts" alone can match a notice about one kind. On a package it can't, because the word can be a store's name. A notice is listed once, with everything on the plate that it names.
- **A recall banner over one shared word.** An FDA record holds the whole ingredient list, so the app's own example, "Sunrise Citrus Blend juice", met a Sunrise energy bar made with orange juice. A name with no brand now needs two words of its own, or all of its words, to be called close. The record is still listed as related, so nothing is hidden.

The reader is also told to look at the inside of cut meat and to list drinks by how they look.

**Tried on ten photos after publishing (30 December 2026).** Ten openly licensed photos from Wikimedia Commons, none of them kept here, went through the live site. What each held was written down and fingerprinted before any was read, going by the photographer's own description and a look at the photo.

- Four burgers with pink inside, three of them ordered medium-rare: all four read as "pink inside", and all four raised the meat card. Two said Avoid and two asked.
- Four grapefruit cocktails: all four raised grapefruit. Two said Avoid, because the reader named grapefruit itself, and two asked. One of the four, a spicy paloma, raised nothing under the old rules.
- Two drinks with no grapefruit: an iced tea was left alone, and an old fashioned with an orange slice got a grapefruit question it didn't need. Taking the slice off the list removes it. Left as it is, because the slice on one of the real palomas looked just as orange.

Ten photos show that it works on photos like these, not how often it is right. The same photos were not read with the old instructions, so nothing here says how much the new ones helped.

The saved answers for 361 real plates were run through the old and the new code: none changed. Only six of those plates held a drink, so that says there are no new false alarms on food, and little about drinks.

Not covered: "Sunrise juice", two words and no brand, would still be called close to that bar, because every word it has is in the record.

### Five smaller fixes from the same report (30 December 2026)

- **A camera that was refused** said "or type the number" and gave nowhere to do it. The screen now has "Type the barcode number", which opens that box. It also shows once the camera has looked for a while and found nothing.
- **"Something else, or none of these"** could stay ticked beside a medicine, which read as a contradiction. The report suggested that it should clear the others. It doesn't: tacrolimus with a steroid is an ordinary pair, the steroid belongs under that choice, and clearing would have switched off the grapefruit rules without a word. The choice is now called "Something not on this list", which is true either way.
- **A turkey and gouda ciabatta** with no ingredient list raised nothing. A ready-made sandwich with turkey or ham now asks about deli meat, from a package's name and on a menu. It is a question, because the name doesn't say the meat is a cold cut. Turkey burgers, meatballs, bacon and sausage, and meatless kinds, are left out. None of the 1,043 saved labels and menu lines and none of the 361 saved plates changed, but only two of those items came close to the rule, so that is thin evidence about false alarms.
- **The heading** stayed on "Fix what's here" after a switch to the barcode number. It now follows the choice.
- **The rules page** counted the care team's own foods as rules in one place and not in another. It counts the 39 built-in rules in both, and mentions the team's foods apart.

### Six gaps found by the seven-viewpoint review (30 December 2026)

Research on what a pharmacist, cardiologist, dietitian, transplant surgeon, RN, LPN and director of nursing would look for turned up six faults that need no clinician to settle. The 39 rules and their levels did not change. They now recognize more, and one link was replaced.

- **Packaged lunch meat.** CDC's list says "unheated deli meat, cold cuts". The package says "Smoked Turkey Breast", so it came back with no flags. A package whose name and ingredients read like sliced turkey, ham, chicken breast or roast beef now asks, and so does a ready-made sandwich or a lunch kit built on them. It never says more than Ask, because a name can't say whether the meat will be eaten cold. A label that says to cook it first is left alone.
- **FDA's juice warning.** The words FDA requires on untreated juice are "has not been pasteurized" (21 CFR 101.17(g)). The app read "pasteurized" in that sentence and showed the Pasteurized tag. It now raises the unpasteurized rule, in the other ways of putting it too, and never shows that tag.
- **Words people type.** "Runny scrambled eggs", "chicken, pink inside", "pork tartare", "Blue Points" and "meat and cheese tray" raised nothing. They do now. Words that leave it open ask instead: a soft scramble, or a whole cut that is pink, which can still have reached 145°F.
- **A dead CDC link.** Nine rules pointed to a page CDC has taken down. They now point to CDC's page on preventing Listeria, which lists the same foods. The enoki rule already used an older address for that page, so the two are one source and the count goes from 31 to 30.
- **Potassium from ordinary salt.** The photo reader tied plain salt on eggs to the potassium rule. That rule now needs the words potassium chloride or potassium salt behind it, the way the herbal lists already do.
- **Before a photo.** Every screen where a photo can be taken now says to photograph only the food and to cover names, tray cards and prescription labels. Whatever is in the picture is sent.

**Lunch meat on real labels.** 2,564 labels from USDA FoodData Central, split in two before any were read. The wording was tuned on one half. On the other half, before it had been looked at, 486 of 524 cold cuts were asked about, up from 39; 149 of 191 sandwiches, up from 54; and 23 of 28 lunch kits, up from 1. Most of the sandwiches left are egg, tuna or chicken salad. Of 487 labels filed elsewhere, 56 were newly asked about. Most were deli meat filed under another heading, and about 5 to 8 were wrong, such as a cookie kit and chicken fries. Four of those kinds were then excluded, so that half has now been seen too.

- Not covered: about 1 in 14 cold cuts still raises nothing, mostly names that give no hint. Canned chicken breast that doesn't say it is canned is asked about, because its label reads the same as sliced chicken.
- 361 saved plates and the saved menus were run through the old and the new code. No plate changed. On the menus, five oysters listed only by name are now caught and nothing else moved. Among USDA's dish names, only "chicken deli sandwich" and its close relatives changed; they now ask.
- No photo was read for this, so the salt fix is tested on the app's side only.

### Recalls are matched on the barcode, and not on ingredient lists (30 December 2026)

Checking the live site after publishing, a made-up "Fresh Apple Juice" raised a Possible recall banner for another firm's apple cider. Looking into that turned up something worse in the other direction.

**A scanned product could be in an open recall and read "No match found".** The recall check only ever used the brand and name. FDA's list that day held 1,055 open food recalls, and 512 of them print a valid barcode. 177 products with a barcode printed in a recall started in the last five years were also in Open Food Facts. Under the names the app would show for them, 138 raised the banner, 34 said nothing matched and 5 were listed as related. One of the 34 was a Whole Foods pico de gallo in a Class I Salmonella recall from August: Open Food Facts calls it "Pico", and FDA's record names only the maker.

- **The barcode now counts.** When the scanned code is printed in a recall started in the last five years, that is a match whatever the product is called. It is listed first, and the line says "This barcode is printed in an open recall". The band still says Possible recall, because a recall often covers only some lots, and the card says to compare them. All 177 now raise the banner. They had to: they were picked by their barcodes, so that is not a measured rate for all recalls.
- **It travels with the product.** It is dropped when a photo shows another product. A saved food keeps it, so the check on opening the app uses it too. It goes to this app's server with the brand and name, in the request body, and is not stored or logged there. FDA and USDA are still never sent a product. A food saved before this has no barcode until it is scanned and saved again.
- **Words count only where the record names the product.** FDA's text also holds ingredients, packaging and who sold it. Those parts no longer raise a banner. With no brand to go by, 60 or so common words (apple, tomato, garlic, sandwich) also stop counting as the product's own. Records that share only those are still listed under related recalls, never dropped.

**Counted on FDA's real list.** The word lists were chosen on one set and checked on another.

- 1,437 dish names typed with no brand, not used for choosing: 238 raised a banner before, 126 now.
- 1,064 ordinary products with a brand, all used for choosing: 33 before, 23 now. Several of the 23 are other products from the same store brand.
- 84 recalled products typed with no brand, not used for choosing: 69 before, 67 now. The two that moved, a mint chocolate chip ice cream and an apricot shortbread, are still listed as related.

**What is left.** A product read from a photo, or typed, has no barcode, so it is still matched on words, and about 1 in 5 of the recalled products above would still say nothing matched that way. Half of FDA's records print no barcode at all. USDA's list turns away this app's test machine, so its matching was tested on made-up records only, and its word matching keeps its old reading of the whole record.
