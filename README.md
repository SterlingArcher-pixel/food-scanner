# Food scanner

A phone web app for people taking immunosuppressant medications. Scan a
barcode on packaged food, take a photo of a plate, a menu or a label, or type
it in, and it flags foods that interact with the medication or carry a higher
infection risk. It also shows possible recall
matches and recent CDC outbreak notices.

This is a personal project and not medical advice. The rule list is a starter
set from CDC, FDA and transplant-center guidance, and no dietitian has reviewed
it. "No flags found" never means safe.

## What each feature needs

| Feature | Needs |
| --- | --- |
| Flags from typed or pasted text | Nothing |
| Barcode lookup (Open Food Facts, then USDA, then NIH supplement labels) | Nothing. `FDC_API_KEY` is optional and lets the server ask USDA |
| Recall check (FDA and USDA) | Nothing. `OPENFDA_API_KEY` is optional and raises FDA's limit |
| My kitchen: saved products, rechecked for recalls on every open | Nothing. The list is kept in the browser |
| CDC outbreak notices | Nothing |
| What's usually in a dish, from USDA's survey recipes | Nothing. The recipes are a file in `public/` |
| Reading a label, menu or meal photo, and likely-ingredient guesses | `ANTHROPIC_API_KEY`. With `PASSCODE_ON` set to true, a `SCAN_PASSCODE` of 12 characters or more as well |

See `.env.example` for the variables. Add secrets in Vercel yourself, under
Project > Settings > Environment Variables, then redeploy. A variable set for
Production only doesn't reach a branch's preview, so photo reading is off on a
test link unless the key and the passcode are set for Preview as well.

**The passcode is switched off for now** (`PASSCODE_ON` in `lib/limits.ts`), so
anyone with the address can have photos read on your Claude account. One
connection gets 20 an hour and everyone together 200 a day, counted in the
server's memory. Set a monthly spend limit in the Claude Console: that is the
only hard cap.

With the switch on, the passcode is the only thing between a stranger and your
Claude key, so:

- make it long and random, not a word or a date;
- set a monthly spend limit on the key in the Claude Console;
- consider a rate limit on `/api/read` and `/api/infer` in Vercel's Firewall.

The app also stops an address after five wrong passcodes for ten minutes. That
brake lives in the server's memory, so treat it as a speed bump, not a lock.

Each photo read and each menu question writes one line to the server's log,
starting `[read]` or `[infer]`: how it went, how long it took, and the model's
own token counts. It never holds the photo or anything read from it. That line
is how to tell why a read failed, and Vercel's free plan keeps it for an hour.
The server waits 60 seconds for Claude and the phone waits 75 in all.

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # unit tests, including the miss test
npm run build    # production build
MISS_REPORT=1 npx vitest run tests/miss.test.ts   # rewrite tests/miss/report.md
```

The miss test runs the rules on 1,043 real package labels and menu lines from 25 restaurants, with answers set before the first run on each. See "The miss test" and "Menu headings" in `docs/decisions.md` for the scores and what they do and don't show.

Node.js 22 or newer.

## How it is put together

- `lib/rules/` holds the rule list and the engine that matches text against it.
  Rules run in the browser, so the medication profile never leaves the phone.
- `lib/product.ts`, `lib/recalls/` and `lib/outbreaks.ts` parse and match the
  outside data. They are pure functions with tests in `tests/`.
- `app/api/` has the server routes that call Open Food Facts, USDA FoodData
  Central, NIH's supplement label database, openFDA, USDA FSIS, CDC and Claude.
- `components/` is the screen.

## Honest limits

- Recall feeds aren't keyed by barcode, so a hit is a possible match. Compare
  the lot codes shown with the package. The app reads FDA's whole list of
  ongoing food recalls and USDA's current recalls and alerts, then matches the
  brand and product words itself.
- USDA's service turns away this app's server (it refuses cloud hosts) but
  allows web pages to call it. So when the server can't check a source, the
  phone asks that source itself and matches the list on the phone. That request
  goes straight from the phone to USDA, FDA or CDC and carries no product. If
  the phone can't reach the source either, the app says it couldn't check.
- My kitchen keeps its list in the browser's own storage, and no server holds
  it. Clearing the site's data erases it, and Safari on an iPhone can erase it
  by itself after a week without a visit. For the recall check, each saved
  item's brand and name go to this app's server in the request body and are
  not stored or logged there. The medication profile and the ingredient lists
  stay on the phone. See "My kitchen" in `docs/decisions.md`.
- CDC's notices come from the list behind its Current Outbreaks page. The list
  doesn't say which outbreaks have ended, so the app shows notices from the
  last six months and links each one. If CDC changes the list, the app says it
  couldn't read it.
- When Open Food Facts has no ingredient list for a barcode, the app looks in
  USDA FoodData Central. Those listings come from manufacturers and can be
  years old, so the screen shows the listing's date and says to check it
  against the package. Set `FDC_API_KEY` (free, from
  https://fdc.nal.usda.gov/api-key-signup) to let the server ask; without it
  the phone asks with USDA's demo key, which allows 30 lookups an hour and 50
  a day from one address.
- When neither has an ingredient list, the app looks in NIH's Dietary
  Supplement Label Database, which needs no key. NIH records what a supplement
  label says and does not check it. The app uses a label only when its own
  barcode is the scanned one, leaves the label's cautions out of what the
  rules read, and shows the month NIH entered it.
- Open Food Facts also files products under categories. A short table in
  `lib/rules/off-tags.ts` maps a few of them to food-safety rules, so a
  product filed under "Smoked fishes" is flagged even when its name doesn't
  say so. A tag can add a flag and never removes one.
- The food rules only read English. A product whose ingredients are on file in
  another language is treated as having no ingredients yet.
- Open Food Facts is volunteer-maintained and has gaps. Photograph the label
  when a product is missing.
- A recipe link is opened by the server, because a browser won't let one site
  read another. It reads the ingredient list that most recipe sites publish for
  search engines, says who is asking, takes no for an answer, and keeps
  nothing. It never opens a private address. Some sites refuse, some publish
  only part of their list, and only English is read, so the list is there to
  compare and to paste over. The steps aren't read.
- A photo of a meal shows only what is on top. The app asks for the dish's
  name before it checks anything, lists what a photo can't show, and never
  ends a meal as "No flags found".
- The photo reader lists the foods it sees, and it misses some. The person can
  take one off, add one, or add a second photo from another angle before
  anything is checked. A second photo only ever adds to the list.
- "What's probably in it" is a guess about a kind of dish, from USDA's survey
  recipes and Claude. It is never what is in the dish on the table, and it
  never takes a flag away. USDA's recipes are a file on this site
  (`public/usda-dishes.json`, from USDA FoodData Central's 2024 survey release)
  that the phone downloads and searches itself, so the dish's name isn't sent to
  USDA. `node scripts/usda-dishes.mjs surveyDownload.json` rebuilds it from
  USDA's next release, due about every two years.

Design and build plan: `docs/superpowers/`.
