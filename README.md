# Food scanner

A phone web app for people taking immunosuppressant medications. Scan a
barcode or a label, or paste a menu, and it flags foods that interact with the
medication or carry a higher infection risk. It also shows possible recall
matches and current CDC outbreak notices.

This is a personal project and not medical advice. The rule list is a starter
set from CDC, FDA and transplant-center guidance, and no dietitian has reviewed
it. "No flags found" never means safe.

## What each feature needs

| Feature | Needs |
| --- | --- |
| Flags from typed or pasted text | Nothing |
| Barcode lookup (Open Food Facts) | Nothing |
| Recall check (FDA and USDA) | Nothing. `OPENFDA_API_KEY` is optional and raises FDA's limit |
| CDC outbreak notices | Nothing |
| Reading a label or menu photo, and likely-ingredient guesses | `ANTHROPIC_API_KEY` and `SCAN_PASSCODE` |

See `.env.example` for the variables. Add secrets in Vercel yourself, under
Project > Settings > Environment Variables, then redeploy.

## Run it

```bash
npm install
npm run dev      # http://localhost:3000
npm test         # unit tests
npm run build    # production build
```

Node.js 22 or newer.

## How it is put together

- `lib/rules/` holds the rule list and the engine that matches text against it.
  Rules run in the browser, so the medication profile never leaves the phone.
- `lib/product.ts`, `lib/recalls/` and `lib/outbreaks.ts` parse and match the
  outside data. They are pure functions with tests in `tests/`.
- `app/api/` has the server routes that call Open Food Facts, openFDA, USDA
  FSIS, CDC and Claude.
- `components/` is the screen.

## Honest limits

- Recall feeds aren't keyed by barcode, so a hit is a possible match. Compare
  the lot code on the package with the notice.
- CDC's notices come from a web page, not a feed. If CDC changes the page the
  app says it couldn't read it.
- Open Food Facts is volunteer-maintained and has gaps. Photograph the label
  when a product is missing.

Design and build plan: `docs/superpowers/`.
