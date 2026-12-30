# Second Beet: the fridge look

Approved by the owner on 29 December 2026 from the tappable screens on the design board ("Looks great, lets build it").

## Why

Finding out whether a food could put you in the hospital is stressful. The old look was a form. Nearly every adult knows
a kitchen fridge, so the app opens on one: the name is spelled in magnets, the doors open to the foods you saved, and an
answer arrives as a note stuck on the door. The checking itself doesn't change.

## What each screen is

- **Home.** The closed fridge. Two big keys: Barcode and Photo. "Type it in" and "My kitchen" under them. The line about
  where photos go, and "Not medical advice", stay on screen. A possible recall match on a saved food shows here in full.
- **While a photo or a barcode is being read.** The same picture, moved in on the door, with what is happening, the time
  so far and Cancel.
- **The answer.** Paper on the door. The overall answer is a banner with a shape and a word, then the name, then the flags
  as before. "Check another" stays at the foot. Barcode and Photo are still two tabs, each with its own answer.
- **My kitchen.** The open fridge. Each saved food is a tag on a shelf edge, a possible recall first, then Avoid, then Ask
  or check. A tap says why. The full list, with recalls, sources and Remove, is under the picture as before.
- **Setup and rules.** The same questions and tables on paper, under the magnets.

## Approaches

1. *Restyle in place.* Swap colors and add the picture as a header. Cheapest, but the fridge would be decoration.
2. *A new home and a new kitchen on top of the same checking code.* **Picked.** The scanner's logic, messages and routes
   stay, and only the screens around them change.
3. *Draw the fridge live in 3D.* Heavier to load, worse looking on a phone, and slow on older ones.

## Rules kept

- Red and amber belong to flags. No green, lime or turquoise inside an answer. A flag is always a shape and a word.
- "No flags found" is gray and says it never means safe. A plate never ends as "No flags found".
- Nothing about what is sent changes. No new outside host. The profile and the saved list stay on the phone.

## Left to the builder, and what was chosen

- **The food in the picture is not the food someone saved.** Tags sit along the shelf edges and are ordered by how much
  they matter, so none of them seems to label the milk behind it.
- **Speed.** Home needs one picture (about 140 KB). The 18 in-between pictures (about 570 KB) load after the page is idle,
  and not at all with data saving or reduced motion on. If they aren't ready, a tap opens the kitchen at once.
- **Short screens.** The picture is anchored near its top and the keys to the foot of the screen, so both show on a phone
  with its browser bars out.
- **Back** from an answer goes to the fridge, not out of the app.
- **Wide screens** show a phone-width column.
