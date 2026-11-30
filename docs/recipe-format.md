# Keira's Kitchen recipe format (v1.4 rules, format version 1)

Every recipe entering the app from outside (ChatGPT import, bulk import)
uses this JSON. Full backups use their own file, described at the end. The app validates it, shows a preview, then
saves it, assigning its own UUIDs, positions and timerSeconds
(timerMin x 60).

Fields:
- format: always "keiras-kitchen-recipe" (reject otherwise)
- version: always 1 (reject otherwise)
- title: text, required. Short and specific, naming what makes this
  version different (e.g. "Spicy jalapeño mac and cheese")
- description: one sentence, or null
- servings: whole number, required (base for the servings scaler)
- prepMin, cookMin: whole minutes, or null. prepMin includes rising,
  marinating and resting time
- tags: 0-5 tags, only from this list: quick, spicy, creamy, protein,
  asian, pasta, noodles, rice-bowls, chicken, beef, seafood, soup, salad,
  burgers, snacks, baking, vegetarian (use [] if none fit).
  - quick: 25 minutes or less in total (prep + cook)
  - protein: designed as a high-protein recipe
  These are the tag ids in src/config/tags.js. A tag written as its label
  (e.g. "Rice bowls", "Soups") is also accepted; unknown tags are dropped
  on import
- ingredients: list, each with:
  - group: section name like "Sauce", or null
  - quantity: number (decimals, never fractions or ranges), or null
    for "to taste"
  - unit: one of g, kg, ml, l, tsp, tbsp, cup, pinch, clove, can,
    slice, bunch, or null for whole items (never "whole" or "piece")
  - item: the ingredient only; preparation words (diced, minced,
    sliced) go in note
  - note: text or null
- steps: list, in order, each with:
  - text: one step, no number in front
  - timerMin: number for any step with a set time of 2 minutes or
    more, else null
- notes: text or null
- source: the original video or web link (https://…) when there is one,
  otherwise "ChatGPT". A link shows a "Watch the video" button in the app

Units: metric, oven in °C, 1 cup = 250 ml.

Example:
```json
{"format":"keiras-kitchen-recipe","version":1,"title":"Shakshuka",
"description":"Eggs poached in a spiced tomato and pepper sauce.",
"servings":2,"prepMin":10,"cookMin":20,
"tags":["quick"],
"ingredients":[
{"group":null,"quantity":1,"unit":"tbsp","item":"olive oil","note":null},
{"group":null,"quantity":1,"unit":null,"item":"onion","note":"finely chopped"},
{"group":null,"quantity":1,"unit":"can","item":"chopped tomatoes","note":"400 g"},
{"group":null,"quantity":4,"unit":null,"item":"eggs","note":null},
{"group":null,"quantity":null,"unit":null,"item":"salt and pepper","note":"to taste"}],
"steps":[
{"text":"Heat the oil and fry the onion until soft.","timerMin":5},
{"text":"Add the tomatoes and simmer until thickened.","timerMin":10},
{"text":"Make four wells, crack in the eggs, cover and cook until set.","timerMin":6}],
"notes":"Add feta at the end if you have it.","source":"ChatGPT"}
```

## Backup file (format "keiras-kitchen-backup", version 1)

Made by "Download backup" on the Recipes tab and read by "Restore from
backup". Unlike the import format above, it holds recipes exactly as the
app stores them (internal schema), so their UUIDs survive and a restore can
tell which recipes are already in the app. File name:
`keiras-kitchen-backup-YYYY-MM-DD.json`.

```json
{"format":"keiras-kitchen-backup","version":1,"schemaVersion":1,
"exportedAt":"2026-11-30T18:20:00.000Z","recipeCount":40,"photoCount":38,
"recipes":[{"id":"…uuid…","title":"Bobotie","servings":6,"tags":["protein"],
  "ingredients":[{"id":"…","position":1,"quantity":2,"unit":"tbsp","item":"sunflower oil","note":null,"group":null}],
  "steps":[{"id":"…","position":1,"text":"…","timerSeconds":null}],
  "photoUrl":"user-id/recipe-id.webp?v=…","isFavourite":true,"…":"…"}],
"photos":{"…recipe uuid…":{"type":"image/webp","data":"…base64…"}}}
```

- schemaVersion: the internal recipe schema (src/lib/recipeRows.js).
  A backup from a newer app version is refused with a plain message.
- photos: each stored photo, keyed by recipe id, as base64 (image/webp or
  image/jpeg). External photo links stay in photoUrl and aren't embedded.
- Restore only adds recipes whose id isn't in the app yet; it never changes
  or deletes anything. Their photos are uploaded again into the current
  user's folder and photoUrl is rewritten to point there.
- Damaged recipes in a file are skipped and counted; unknown tags are
  dropped and at most 5 kept, as with imports.
