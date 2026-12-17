# Live-data food scanner: design

Date: 2026-12-17. Approved by the owner in chat.

## Intent

The owner wants to scan real products on his phone in a store and get the same
medication and food-safety flags as the Claude demo, plus recall and outbreak
information from the official sources. The demo page can't call outside
databases or use the camera, so this is the point where the scanner becomes a
real app on his own stack.

## Goals

- Scan a barcode with the phone camera, or type the number, and get the
  product name, brand and ingredients from Open Food Facts.
- When the product is missing or has no ingredients, photograph the label and
  have Claude read it (name, ingredients, label statements), as the demo does.
- Keep the demo's rule list, sources, evidence labels, label-statement checks,
  safer-choice lines and care-team list unchanged.
- Keep menu mode: paste or photograph a menu, with Claude's likely-ingredient
  guesses shown as "Ask".
- Recalls strip under a product: possible matches from FDA (openFDA food
  enforcement) and USDA (FSIS recall API).
- Outbreak notices strip: any current CDC notice that names a food in the
  product or dish.
- Profile (medications, care-team list) lives on the phone only.

## Non-goals for this pass

Restaurant inspections (separate project, one city first). Accounts, a
database, saved scan history. Nutrition limits. More medications. A native
app. Folding this into SecondPulse.

## Anti-goals

- Any "safe" or "not recalled" claim. The best outcomes are "No flags found"
  and "No match found in FDA or USDA lists as of [time]".
- A risk percentage or blended score.
- Claude deciding what is risky. Claude only reads text and names likely
  ingredients; the fixed rule list does the flagging.
- Medical information stored on, or sent to, a server.
- Silent failure. When a source can't be reached the app says "couldn't
  check", never "nothing found".

## Constraints

- Neither recall feed is keyed by barcode. USDA's records describe products
  in free text; FDA's docs didn't confirm a barcode field. Matching is on
  brand and product words, so every hit is a "possible match" and the user
  compares the lot code.
- CDC outbreak notices are a web page, not a feed. The app parses it, which
  can break when CDC changes the page. It must fail visibly.
- Open Food Facts is volunteer-maintained and has gaps.
- The build workspace can't reach these services. Unit tests run on fixture
  data; the real services get checked on a Vercel preview.
- Creating the Vercel project needs the owner's OK. He adds the Claude API key in
  Vercel himself.
- The photo-read routes spend his Claude API key, so they sit behind a
  passcode.

## Approaches considered

1. **Real app on the owner's stack (picked).** Next.js on Vercel with server
   routes that call the real services. The only option that does barcodes and
   uses the sources of record.
2. **Stand-in inside the Claude demo page.** Claude's web search would fill in
   recalls and notices. Works today, but it is slower, can miss things, and
   can't do barcodes at all.
3. **Add it to SecondPulse.** No SecondPulse project exists on the connected
   Vercel account, and it would couple two unfinished apps. Revisit later.

The owner picked 1.

## How it gets made

Decided with the owner:

- Next.js on Vercel, as a new project.
- No database and no accounts in this pass.
- His Claude API key, added by him as a Vercel environment variable.

Builder's calls:

- TypeScript, App Router, default Node.js runtime. No Vercel config file is
  needed.
- Rule evaluation runs in the browser, so the profile never leaves the phone.
  Prompts to Claude carry the full built-in ingredient vocabulary, never the
  profile or the care-team list.
- Server routes: `GET /api/product/[code]`, `GET /api/recalls`,
  `GET /api/outbreaks`, `POST /api/read` (photo), `POST /api/infer` (menu
  guesses), `GET /api/status` (which features are switched on).
- Caching: product lookups 24 hours, recalls 1 hour, CDC page 24 hours. The
  24-hour cache is the "once a day" CDC check; no scheduler.
- Claude is called over the Messages API directly with `ANTHROPIC_API_KEY`.
  Model name comes from `ANTHROPIC_MODEL`, with a default. Vercel AI Gateway
  is an alternative if the owner would rather not manage a key.
- `SCAN_PASSCODE` gates the two Claude routes. The phone asks for it once and
  keeps it on the device. With no API key set, photo reading is hidden.
- Barcode scanning uses the browser's built-in detector where it exists and a
  JavaScript fallback elsewhere. Typing the number always works.
- Tests with Vitest. Parsers and matchers are pure functions tested on
  fixtures.

## Behavior that matters

**Product lookup.** Try the code as scanned; if not found and it has 12
digits, retry with a leading zero. Return found/not found, name, brand,
ingredients text and the Open Food Facts link. "Found but no ingredients"
is its own state that prompts for a label photo.

**Recall matching.** Only ongoing or active recalls count. A recall is a
possible match when its text contains the product's brand and at least one
distinctive word from the product name. With no brand, it needs two
distinctive product words. Generic words (flavors, sizes, "organic",
"original") don't count. Show at most three per source, newest first, each
with: source, what was recalled, reason, date, class, recall number and a
link to the agency's recall page.

**Recall wording.** One of three per source: "Possible recall match",
"No match found in FDA or USDA lists as of [time]", or "Couldn't check
[source] right now". Always followed by "Compare the lot code on your
package with the notice."

**Outbreak notices.** Read the notice titles on CDC's active-investigations
page. A notice matches when a food it names appears in the product name,
ingredients, or dish text. Show the notice title, a link to CDC and the time
checked. If the page can't be read or no notices parse, say so and link to
the page.

**Flags.** Ported from the demo without changing behavior. The port is
verified by the same sample and edge-case checks used on the demo.

## Left to the builder

Screen layout (reuse the demo's look and its sticker-style flags), the
barcode fallback library, parser tolerances, and error copy.

## Changes after the build review (17 Dec 2026)

An independent review of the finished build, and a look at what the four
services really return, changed these points. Where this section and the text
above disagree, this section is the current design.

- **Recalls are matched against whole lists, not query results.** The app reads
  every ongoing FDA food recall (1,030 records on 17 Dec 2026, two requests) and
  USDA's current recalls and alerts, keeps both for an hour, and matches the
  brand and product words itself. A query narrower than the matcher could miss
  a record, and that miss would read as "No match found". The product is never
  sent to FDA or USDA.
- **USDA "current" means** not archived, in English, and either an open recall
  or an alert USDA still marks active. The service also returns a decade of old
  alerts and Spanish copies; those are dropped.
- **A recall hit shows its lot codes** (FDA) or package lines (USDA), ranks the
  record that names the most product words first, and says "3 closest of N"
  when more matched.
- **A product too thin to match** (no usable brand word and fewer than two
  product words) gets "Add the brand or a fuller product name to check recalls",
  not "No match found".
- **CDC notices come from the list behind CDC's Current Outbreaks page**, a CSV
  with the columns Contaminated Food, Germ and Year. The page's HTML holds no
  notice links, so reading link titles found nothing. The list doesn't say which
  outbreaks have ended, so the strip shows notices from the last six months as
  "recent", lists every one of them, and links each to CDC.
- **A notice matches on the food itself.** "Organic Carrots" matches carrots;
  describing words are dropped. Words that change what the food is (raw, shell,
  frozen, powdered) are required in an ingredient list but not in a product
  name, so an egg carton matches "Shell Eggs" and the egg in a cookie doesn't.
  For milk, cheese, flour and juice the name has to say raw too. The first live
  test matched Doritos to a raw milk cheese notice; this rule is the fix.
- **"No flags found" needs a checked ingredient list.** Label statements alone
  ("Keep refrigerated"), a photo that showed no ingredient list, and an
  ingredient list in another language all read as "No ingredients on file yet".
  A menu dish with only a name reads "Name only".
- **The brand is displayed but not matched against the food rules or CDC
  notices.** A brand called Sprouts is not a food.
- **Photo reading needs a passcode of 12 characters or more**, and five wrong
  guesses from one address pause that address for ten minutes.
- **The barcode reader's program is served from the app itself**, not from an
  outside CDN.
- **A long menu says what was left out**: lines past 60, dishes past 40 in a
  photo, and dishes that didn't fit in one request to Claude.
- **The phone is the fallback reader.** USDA answers this app's server with
  "Access Denied" (it refuses cloud hosts) but allows web pages to call its
  recall service. When the server can't check FDA, USDA or CDC, the page asks
  that source directly, reads the same whole list and matches it on the phone.
  No product is sent. If that fails too, the strip says it couldn't check.
- **Requests from the server name the app** in their User-Agent. CDC refused
  requests that didn't.
