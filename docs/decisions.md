# Decisions

## 2026-11-19: Project set up

- **Name:** Keira's Kitchen. Used for the app title and the manifest `name` and `short_name`.
- **Repo / URL slug:** `keiraskitchen`
  - GitHub: https://github.com/Matthew-BFB321/keiraskitchen
  - Production: https://keiraskitchen.vercel.app
- **Purpose:** get Keira from "I want to make that" to step 1 on screen faster
  than asking ChatGPT.
- **Stack:** React + Vite, React Router for screens, vite-plugin-pwa with
  `registerType: 'autoUpdate'` so installed copies update themselves on next
  launch. No backend yet; recipes start as a local JSON file.
- **Mobile-first at 360px wide.** The phone in the kitchen is the main device.

### Why a web app, not a native app

Distributing a native iPhone app isn't free: it needs a paid Apple Developer
membership for TestFlight or the App Store, and free sideloaded builds expire
after 7 days. An installable PWA costs nothing, installs from Safari via "Add to
Home Screen", runs full-screen, works offline, and updates by simply deploying.

### Data conventions

- `schemaVersion: 1` at the top of the data so future formats can be migrated.
- Every recipe, ingredient and step has a UUID; order uses `position`.
- Metric units as used in South Africa: g, kg, ml, l, tsp, tbsp; °C for ovens.

## 2026-11-19: Recipe import format (spec v1.1)

- **Recipes come in through one JSON format**, defined in
  `docs/recipe-format.md` (format version 1, v1.1 rules). ChatGPT imports,
  bulk imports and backup restores all use it.
- **Why:** Keira's own ChatGPT turns a recipe into this JSON, and the app only
  validates it, shows a preview and saves it. So the app needs no built-in AI,
  no API key and no API costs.
- **Instagram recipes are added manually** through the Recipe builder, not
  through ChatGPT.
- **Import format ≠ internal storage.** On save, the app assigns its own UUIDs
  and positions and converts `timerMin` to `timerSeconds` (× 60). Internal
  storage keeps its own schema.

## 2026-11-19: Internal schema gains `group` and `source`

- Ingredients now have an optional `group` (section name like "Sauce", or
  null), and recipes have an optional `source` (where the recipe came from, or
  null). Both are kept from the import format so nothing ChatGPT provides is
  lost on save.
- The sample data in `src/data/recipes.json` doesn't have these fields yet;
  treat a missing value as null.

## 2026-11-19: Fixed tag list

- Tags come from a fixed list in `src/config/tags.js`, shown in this order:
  Pasta, Asian, Protein, Baking, Quick, Burgers, Creamy. Recipes store the
  lowercase id; screens show the label.
- **Why:** the list is chosen from how Keira actually looks for recipes.
  Free-form tags from ChatGPT ("dinner", "south african", "one tray") would
  fill the chip row with clutter. Ingredients like garlic are found with the
  search box, not tags.
- At most 3 tags per recipe; none is fine. On import, tags are matched to the
  list ignoring case, and unknown tags are dropped and listed as fixes.
- The Library only shows chips for tags that at least one recipe uses.
- Recipe format rules bumped to v1.2 (format version stays 1).

## 2026-11-20: Recipe builder uses plain text

- Ingredients and steps are typed as two plain text boxes, one ingredient or
  step per line, instead of a card per row with move/remove buttons. Each box
  shows a live "Read as" preview of exactly what Save will store.
- Ingredient lines: optional amount ("1/2", "1 1/2", "½", "2-3"), optional
  unit (allowed units and the importer's synonyms), then the item; anything
  after the first comma is the note. A line ending in ":" starts a section.
  Amounts and units go through the importer's own rules and validator.
- Step lines: leading numbers ("1.", "Step 2:") are removed. The first time
  mentioned ("10 minutes", "1 hr 30 min", "an hour") becomes the step's timer
  if it's 2 minutes or more. A line can end with "(timer 5 min)" to set a timer
  the text doesn't mention, or "(no timer)" to turn one off; the mark is not
  saved in the step text. Editing adds these marks where needed so timers
  survive a round trip.
- Editing keeps the recipe id, photo and favourite, but ingredient and step
  ids are regenerated on every save (rows no longer have an identity of their
  own). Cook-mode ticks for a recipe edited mid-cook don't carry over.

## 2026-11-20: Recipes stored in Supabase, with email/password login

- **Storage:** one Supabase table, `recipes`, with **one row per recipe**:
  `id`, `user_id`, `schema_version`, `title`, `is_favourite`, timestamps, and
  a `data` JSON column holding everything else (description, servings, times,
  tags, ingredients, steps, notes, source, photoUrl). SQL:
  `supabase/migrations/001_recipes.sql`.
- **Why one row with JSON instead of three tables (recipes, ingredients,
  steps):** a recipe is always saved and read as a whole. One row means each
  save is a single atomic write, so a recipe can never be left half-saved
  (e.g. new ingredients but old steps) if the connection drops mid-save. It
  also needs no joins, mirrors the import format, and keeps ingredient and
  step order exactly as stored. `schema_version` lets the JSON shape be
  migrated later. Title and favourite get their own columns because the
  Library lists and toggles them.
- **Security:** row level security limits every user to rows where
  `user_id = auth.uid()` for select, insert, update and delete. The two
  accounts are separate: each sees only its own recipes (no shared household
  collection). The browser only ever has the publishable (anon) key, which is
  safe with RLS; the secret/service_role key is never used in the app.
- **Login:** email and password only; accounts are created in the Supabase
  dashboard and public sign-ups are off. supabase-js keeps the session on the
  phone and refreshes it, so Keira stays logged in.
- **Saving feels instant:** the screen updates straight away; if Supabase then
  fails, that one change is undone and a toast says so.
- **Offline:** the last loaded recipes are kept in localStorage, so the app
  still opens and shows recipes with no signal (read only; changes are
  refused with a message). Logging out removes that copy from the phone.
- **Sample recipes** (`src/data/recipes.json`) are test data only and are not
  put into Supabase.

## 2026-11-29: Recipe photos in Supabase Storage

- **Where:** a private bucket, `recipe-photos` (SQL:
  `supabase/migrations/002_photos.sql`). Files are named
  `{user_id}/{recipe_id}.webp` (or `.jpg`); storage rules let each user read
  and write only inside the folder named with their own user id.
- **How a recipe points at its photo:** `photoUrl` holds a reference
  `"{path}?v={timestamp}"`, not a web link. The version changes on every new
  photo, so no phone keeps showing an old cached picture. A full `https://`
  link is still allowed and shown as it is (external photos).
- **Showing photos:** the bucket is private, so photos are shown through
  signed links valid for 7 days, requested in batches and renewed when less
  than a day is left. Links are kept on the phone (localStorage) so reopening
  the app reuses them and the browser's cached copy, which also lets
  already-seen photos show offline. The grey placeholder shows while loading,
  with no photo, offline, or if loading fails (never a broken-image icon).
- **Size:** photos are resized on the phone before upload: longest side
  1200 px, WebP where the browser can make it, otherwise JPEG (iPhone Safari),
  aiming for about 150 KB. The bucket refuses files over 2 MB.
- **Builder:** photo changes wait for Save, like the rest of the form, and
  are uploaded under the recipe's final id afterwards. On the Recipe screen,
  Add/Change/Remove apply straight away.
- **Clean-up:** removing a photo or deleting a recipe deletes the file once
  the database change is confirmed. If an upload succeeds but saving the
  recipe then fails, the file is left until the next photo for that recipe
  replaces it (private and harmless).

## 2026-11-29: Tag list v2 (17 tags, up to 5 per recipe)

- The fixed list in `src/config/tags.js` grows to 17 tags, in this order:
  Quick, Spicy, Creamy, Protein, Asian, Pasta, Noodles, Rice bowls, Chicken,
  Beef, Seafood, Soups, Salads, Burgers, Snacks, Baking, Vegetarian.
- Up to **5** tags per recipe (was 3), in the importer and the builder.
- Definitions, so ChatGPT tags consistently: **quick** = 25 minutes or less in
  total; **protein** = designed as high-protein.
- Some labels differ from their ids ("Soups" / `soup`, "Rice bowls" /
  `rice-bowls`), so the importer accepts either the id or the label.
- Unused tags stay hidden in the Library chips, so the row only grows as her
  recipes use more tags. Recipe format rules bumped to v1.4.

## 2026-11-30: Inspire home page and bottom tabs

- Home (`/`) is now **Inspire**, a 3-column photo wall; the Library moves to
  `/recipes`. A bottom tab bar switches between them and shows only on those
  two screens (not on Recipe, Cook mode, Builder, Import or Login).
- Inspire's order is shuffled **once per app session** and kept in memory
  (`src/lib/tabSessions.js`), so coming back from a recipe looks the same.
  Shuffle makes a new order. Recipes added since go first; deleted ones drop
  out. A reload or relaunch shuffles again.
- Both tabs remember their state for the session: Inspire its tag and scroll
  position, Recipes its search text, tag and scroll position. Signing out
  clears it.
- Back from a recipe (and from Import, a new recipe in the Builder, or a
  delete) returns to whichever tab she was last on (`src/lib/lastTab.js`), so
  it survives a trip through Cook mode or Edit.
- Every other screen now opens scrolled to the top (`ScrollToTop`); before,
  a recipe could open part-way down after scrolling a long list.
- Tiles use `loading="lazy"`; signed photo links still come in one batched
  request, cached for 7 days.

## 2026-11-30: Backups (with photos) and a Supabase keep-alive

- **Backup file:** "Download backup" on the Recipes tab saves one JSON file,
  `keiras-kitchen-backup-YYYY-MM-DD.json`, with every recipe in the
  **internal schema** (not the import format) plus each stored photo as
  base64. The internal schema keeps the UUIDs, which is what lets a restore
  tell what's already in the app. CLAUDE.md rule 6 and
  docs/recipe-format.md were updated to say so.
- **Saving on iPhone:** preparing (downloading photos) and saving are two
  taps, because iOS only opens the share sheet straight after a tap. On
  iPhone/iPad the share sheet opens ("Save to Files"); elsewhere it's a
  normal download. Photos that can't be fetched are counted and shown before
  saving.
- **Restore only adds:** it adds recipes whose id isn't in the app yet and
  never updates or deletes, matching by id only (never title). Photos are
  uploaded first, as they are, into the current user's folder; if one fails
  the recipe is still added without it. It stops at the first recipe that
  can't be saved; restoring again safely adds only what's still missing.
- **Keep-alive:** `.github/workflows/keep-alive.yml` runs every 3 days (and
  by hand) and makes one REST request with the anon key: it calls
  `public.keep_alive()` (see 2026-12-02 below). The database round trip is
  the activity that keeps the free project from pausing. It uses repository secrets `SUPABASE_URL` and `SUPABASE_ANON_KEY`,
  never the service_role key. GitHub turns off scheduled workflows after 60
  days without a commit to the repo (it emails first); re-enable it from the
  Actions tab.

## 2026-12-02: Keep-alive calls a keep_alive() function, not the recipes table

- The first keep-alive read `recipes` with the anon key and got HTTP 401,
  because 001 revokes all anon access to that table, which is intended.
- Rather than open anything on `recipes`, `supabase/migrations/003_keep_alive.sql`
  adds `public.keep_alive()`: `select 1`, no table access, `security invoker`,
  `search_path` pinned to empty, execute only for anon and authenticated.
  The workflow POSTs to `/rest/v1/rpc/keep_alive` and expects HTTP 200.
- The `recipes` table, its policies and grants are unchanged.
- On failure the workflow prints the HTTP status, the response body and a
  hint (404 = run 003, 401/403 = key, 5xx = project paused).

## 2026-12-03: "Homey" restyle, stage 1 (theme, fonts, components)

- Palette, fonts, borders, radii and solid "raised" shadows all live in
  `src/theme.css`. Existing role names (`--color-bg`, `--color-primary`, …)
  now point at the Homey palette; `--color-bg` #F7EFE4 is also in
  `index.html` and the manifest.
- Fonts are self-hosted with @fontsource (latin subset only): Young Serif
  (titles, recipe title, big numbers, with lining figures), Nunito (all
  reading text), Caveat (small accents only: section labels, ingredient group
  names, "Step N"). Workbox precaches the woff2 files so they work offline.
- Shared controls live in `src/styles/controls.css` (`.btn` primary /
  secondary / danger, `.icon-btn`, `.chip`, `.card`, `.input`, `.hand`);
  screens add these classes and keep only layout in their own CSS.
- Contrast: every text pair is at least 4.5:1. Terracotta text fails on linen
  (4.2), so handwritten labels use accent dark #87391F (7.0); muted text is
  never placed on blush (4.3). Checked on every screen with an automated audit.
- Destructive buttons are outlined with #A3262A text, never a terracotta or
  red fill.
- Each tag has a fixed chip colour (butter, blush, sage or surface) in
  `src/config/tags.js`; selected chips are terracotta.
- Layout is unchanged except two approved changes: the Recipes title reads
  "Recipes", and the search field has a magnifier icon.
- `design/` (mockups and drawings) is committed as source material only; the
  app never imports or bundles anything from it.

## 2026-12-03: Photo editing lives in the builder

- The Recipe screen shows a finished recipe: with a photo, there are no
  photo buttons on or around it. Change photo and Remove photo (with its
  confirmation) are in Edit (the builder), alongside Add photo.
- Without a photo, the Recipe screen keeps one small "Add a photo" button in
  the empty photo area, using the same upload as before.

## 2026-12-04: "Homey" restyle, stage 2 (details, wordmark and hero)

- Keira's wordmark (`src/assets/wordmark.svg`) and hero mark
  (`src/assets/hero.svg`) are made from the drawings in `design/drawings/` by
  hand, never in the build: canvas clip and transforms removed, viewBox
  cropped to the drawing, `#BF5F3C` recoloured to the theme terracotta
  `#B8553A`, embedded metadata dropped, then svgo (run once with npx, not a
  dependency). In the wordmark, the white fills inside "e", "a" and "s" were
  turned into real holes, so the background shows through on any colour.
  "KITCHEN" is outlined in the drawing, so no font is needed.
- Both are `<img>` files, precached by the service worker so they show
  offline. The wordmark is about 160px wide in the Inspire header (keeps the
  h1, alt "Keira's Kitchen"); Shuffle is a round icon button beside the +.
- The hero (about 120px, decorative) sits above the message in the existing
  empty states only: no recipes (Inspire and Recipes) and no search matches.
  There is no "no favourites" state: that section simply hides.
- Ingredient lists show the amount in a fixed bold column (5.5em, so it
  scales with the text; her longest amount, "20 cloves", fits on one line at
  360px, including the cook-mode sheet at double servings). On the Recipe
  screen they sit on an index card: ruled rows and a pink margin line.
- Cook mode: the current step is a raised card, done ticks are sage, step
  chips are butter pills, running timers sit on blush (ink text only), and
  Start timer is butter with a clock icon.
- Handwritten lines: "What do you feel like tonight?" on Inspire and "from
  Keira's Kitchen" above the recipe title (not on the Import preview).
- Not added, as decided: a "new!" sticker, a wavy photo edge, Finished or
  Splash screens.

## 2026-12-04: App icons and iPhone splash screen

- Icons come from Keira's drawings `design/drawings/icon.svg` (terracotta
  square, linen "K") and `icon-maskable.svg` (smaller K, inside the maskable
  safe circle). `public/pwa-192x192.png`, `pwa-512x512.png`,
  `maskable-512x512.png`, `apple-touch-icon.png` (180, opaque, square: iOS
  rounds it) and `favicon.svg` are generated, not drawn by hand.
- Only the iPhone 14 Pro (1179×2556) has a startup image; other iPhones get
  no custom splash. It shows the hero, the wordmark and "made for Keira, by
  Matt" in Caveat on linen. It is linked from `index.html` with that
  device's media query and is not precached (iOS keeps its own copy).
- The same "made for Keira, by Matt" line (Caveat, muted #75604F) sits at the
  very bottom of the Recipes screen, under Backup / Restore / Log out. It is
  on no other screen.
- To change any of them: edit the drawing, run `node scripts/make-icons.mjs`
  (headless Edge renders each PNG at its exact size; no build dependency),
  and commit the PNGs. Because iPhones cache the home-screen icon when it's
  added, delete the icon and add it to the home screen again to see a change.

## 2026-12-07: Chosen servings are remembered per recipe, on this phone

- The last servings Keira chose for a recipe are kept in localStorage
  (`keiraskitchen.servings.v1`, keyed by recipe id; `src/lib/servingsMemory.js`)
  and used when the recipe opens again, on the Recipe screen and in cook mode
  (after `?servings` and the session's cook progress).
- Only differences are stored: choosing the recipe's own number (Reset, or
  stepping back to it) forgets the entry. "Original recipe · Reset" shows
  whenever the number differs, as before.
- Never written into the recipe, Supabase, backups or the recipe format.
- Forgotten when the recipe's delete is saved (not if the delete fails), and
  all of them on log out, like the other per-phone data.
- If the recipe's own servings are later edited, the remembered number stays
  as she chose it (it's an absolute count).
