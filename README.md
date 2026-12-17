# StyleMuse

Personal AI wardrobe + stylist. Local-first: no backend, no accounts. Everything is stored in your browser (IndexedDB).
Photos are processed on-device (resize, background removal, colour detection); only small JPEG previews and
text go to Google Gemini for classification and styling.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
```

1. Get a key at https://aistudio.google.com/apikey and paste it in **Settings**.
2. Check the model name in Settings against AI Studio (default `gemini-flash-lite-latest`). Free-tier quotas change often and
   differ per model.
3. **My Wardrobe → Add clothes**: select photos (one garment per photo, plain background). First run downloads the
   background-removal model (cached afterwards). Untick "Remove background" to skip.
4. Fix any item marked REVIEW (AI details can be wrong), then use **AI Stylist**.

## Styling tools

- **Colours** come from Gemini (it corrects for yellow or dim lighting). If it returns none, the pixel-based colour stays.
  Still best: photograph in daylight on a plain light surface. Colours are always editable.
- **👍 / 👎 and Save** feed the next requests: liked/saved looks are sent as taste signal, disliked ones as combinations to avoid.
- On any look: **↻** swaps a piece for another of the same category, **✕** removes outerwear/accessories, **+ add piece** adds
  outerwear/accessories. After a change, **Refresh notes** rewrites the explanation for the new combination.
- **Another like this** generates one new look in the same mood that doesn't repeat what's on screen.

## Wear history

- **I wore this** on any look (Stylist or Saved Looks) logs today for every piece in it; click again to undo. **Wore it today** in
  an item's editor logs a single piece. Each wardrobe tile shows `never worn` or `worn 3× · 12 days ago`.
- **Not worn lately** (wardrobe filter) lists pieces unworn for 30+ days, longest-idle first. A piece you just added isn't counted
  as neglected until it's 30 days old.
- **Rotate my wardrobe** (Stylist tab) has three modes and a "days" window you can set to anything from 1 to 3650 (7 = a week,
  30 = a month, 180 = six months). Pieces count as "recent" if worn within that many days (today counts).
  - **Off:** no wear history is sent to the stylist.
  - **Soft** (default, 7 days): Gemini is told which pieces are recent (and how long ago) and asked to avoid them, and to use pieces
    idle for 30+ days when they suit. It may still reuse pieces if it likes.
  - **Hard:** looks are built only from tops, bottoms and dresses not worn within the window. If your wardrobe is too small to fill
    every look, the rest are topped up from the whole wardrobe (longest-unworn first) and each says which pieces it reuses.
    A piece you pin with "Style this item" is always allowed. Shoes, outerwear and accessories are never restricted.
- **Never repeats a worn look:** in Soft and Hard modes the stylist is told which top/bottom/dress combinations you wore inside the window. If it still
  returns one, the app asks again once, then drops that look (or keeps it with a warning if it's the only option). Shoes, outerwear
  and accessories don't count as a different look. With a small wardrobe there are fewer fresh combinations, so you may get fewer looks.
- **Fixing mistakes:** every wear date on a look or item has a ✕ to remove it, for any day. "Worn today ✓" also undoes pieces that
  were logged through a look.
- The wear log is included in Export/Import backup and cleared by Delete all data. Older backups still import.

## Elevate this look and Gaps

- **Elevate this look** (button on every look card): the stylist judges the look and answers with, in this order: pieces from *your own* accessories and outerwear to add (one-tap Add), pieces to consider taking off, practical styling moves, optional hair and makeup ideas (tick the box first), and, clearly separated, up to three things you don't own with a plain shopping-search link. Every suggested piece is checked against your wardrobe; invented or wrong-category ids are dropped. The result is saved on the look.
- **Gaps** tab: facts counted straight from your items (no AI), then "Find my gaps" asks the stylist for at most five missing pieces ranked essential / useful / nice, each with the owned pieces it would work with. An optional budget note goes into the request. It is told to return few or no gaps if your wardrobe is already versatile. Needs at least 5 pieces.
- **Preview board:** under the verdict, a second board shows the elevated look with your real cutouts: green outline = piece from your wardrobe to add, faded and crossed out = suggested off, dashed tile = not owned (opens an image search so you can see what it is). **Apply all** puts every owned suggestion on and takes the suggested ones off.
- Both come from the model's general styling knowledge. There is no live trend research and no product or price lookup; links open a Google Shopping search for the described item.

## Wardrobe filters and collections

- **My Wardrobe:** "Filters" opens colour / season / occasion / style dropdowns that list only values you actually have (with counts) and combine with each other, the category chips, search and favourites. "Recently added" shows what you added in the last 14 days.
- **Saved Looks:** create collections (Work, Date night, Travel...), tick which collections each look belongs to, and switch between them with the chips at the top. Rename or delete a collection from its own view; deleting never deletes the looks. Collections are included in Export/Import backups.

## Home, style profile, prices

- **Home** (opens first): quick-style buttons (Work day, Dinner tonight, Casual weekend, Date night, plus one per favourite aesthetic) fill in the Stylist for you without calling Gemini; recent looks; looks you liked (👍); pieces not worn in 30+ days with a "Style this" button; today's weather if you set a city; and your wardrobe in numbers (wears, most worn, spend and cost per wear when prices are set).
- **Style profile** (Settings): favourite aesthetics, colours you love and avoid, comfort rules (No heels, Prefer trousers, I run cold...; contradictory ones switch each other off), and a shopping budget. All of it, plus the free-text box, is sent with every stylist, Elevate and Gaps request. A preview line shows exactly what the stylist sees. The budget is only used by Gaps.
- **Item details:** your own tags (searchable, filterable, sent to the stylist), price paid and purchase date. Cost per wear = price / distinct days worn, shown in the item editor and on Home. Prices are in dollars.

## Insights, split photos, image export

- **Insights tab** (was "Gaps"): "Your habits" is counted from your wear log with no AI: how many pieces you actually wear (30 and 90 days), pieces never worn, most worn, where wears go by category, the colours you really wear, your favourite top/bottom/dress combinations, how often you repeat a full look, and which aesthetics your saved or liked looks lean toward. Below it, the wardrobe facts and the gap analysis from before. Log wears with "I wore this" / "Wore it today" for it to have anything to say.
- **Photos with several pieces:** in Add clothes, tick "My photos show several pieces". Gemini finds each piece (one call per photo), the app crops them at full resolution, and each crop goes through the normal background removal and classification. If it finds fewer than two pieces, or the call fails, the photo is added whole and the log says why. Needs your Gemini key. Check the crops afterwards: a box can clip or merge pieces that touch.
- **Save as image:** every look card has a "Save as image" button that renders the board (name, aesthetic, occasion, your real cutouts and names) to a 1080 px wide PNG. On phones with a share sheet it opens that; otherwise it downloads.

## Plan: week planner and trip packing

- **Plan tab → This week**: seven days from today. Pick a saved or recent look for a day, or press **Style this day**: one stylist call that uses that day's forecast (needs a city in Settings) and avoids the tops, bottoms and dresses you've already planned. A warning appears when the same top, bottom or dress is planned on two days (shoes and layers may repeat). **I wore this** on today's row logs the wear like everywhere else.
- **Plan tab → Trips & packing**: destination, start date, number of days (1 to 30), activities, and whether you can do laundry. One stylist call returns a capsule from your own wardrobe plus a look per day. The app enforces the size (for example 3 days without laundry: at most 2 tops and 1 bottom), drops any id that isn't yours or isn't in the capsule, and tells you what it trimmed. You get a tickable packing list (ticks are saved) and "Not in your wardrobe" extras (max 2, optional). The forecast is used only for dates within 16 days; otherwise the stylist uses typical climate and the page says so.
- **Place fields autocomplete.** The Settings city and the trip destination show suggestions after 3 letters (Open-Meteo place search). Picking one stores its coordinates, so weather never guesses; the box shows a green check. If you edit the text afterwards the pick is dropped and the box says so; "no place found" is shown for nonsense. A trip can't be created until its destination is picked. An old typed-only city keeps working (matched by name) but is flagged until you pick it.
- **Stylist tab** now remembers its form and latest looks across tab switches and reloads.
- Plans and trips are included in backups and cleared by "Delete all data". Database schema is v4 (upgrades v3 automatically).

## Trip editing, originals, photo log, product links, calendar

- **Edit trip**: change destination, dates, days, activities or laundry any time. If you change something that affects packing, the plan shows a warning until you press "Plan again" (renaming doesn't count).
- **Original photos**: new pieces keep the uncut photo (max 1600 px) when "Keep the original photo" is on in Settings (default on). In the item editor you can view it, download it, "Re-cut background" (needs the background model) or "Use full photo" (undo the cutout). Settings shows how much space originals use and can delete them all. Backups leave originals out unless you tick "include original photos" (the file gets much bigger). Items added before this have no original.
- **Plan → Log from photo**: upload a photo of an outfit; Gemini (1 call) matches it to your wardrobe. High and medium matches are pre-ticked, low ones aren't; you can untick, add a missed piece by hand, pick the date, and optionally save it as a look. Pieces it saw that you don't own are listed. The photo isn't stored.
- **Add from a product link** (inside Add clothes): paste a product page link; Gemini reads the page (1 call, its URL-reading tool) and fills in name, brand, category, colours, material, price (only if shown in USD) and keeps the link on the item. The product photo is downloaded if the shop allows it, which many don't; then you choose a photo yourself. It never invents details: unreadable or blocked pages give an error.
- **Calendar**: Plan → This week → "Import calendar (.ics)". Export an .ics from Google/Apple/Outlook calendar. It reads the next 90 days (timed and all-day events, multi-day, cancelled ones skipped, and daily/weekly/monthly/yearly repeats with INTERVAL, COUNT, UNTIL and exceptions). Events show on each day, and "Style this day" sends that day's event titles and places to Gemini so the look suits them. It's a one-time copy: import again to refresh. There is no live Google sign-in.
- Database schema is now v5 (adds `events`); upgrades automatically.

## Put it on your phone (HTTPS + install)

Over plain HTTP the phone can use the app but can't install it and loses WebGPU. Hosted on HTTPS it works like an app
(home-screen icon, opens offline, camera works, faster background removal).

1. `npm run build` produces the `dist/` folder (about 1 MB, static files only, no server and no secrets inside).
2. Put `dist/` on any static host. Cloudflare Pages ("Direct Upload": drag the folder in, or connect a Git repo with build command
   `npm run build` and output directory `dist`), Netlify (drag-and-drop deploy) and Vercel all work. Menu names change, so follow the
   host's current "deploy a static site" page.
3. Open the URL on your phone. **iPhone (Safari):** Share → Add to Home Screen. **Android (Chrome):** menu → Install app.

What to know:
- **Each device keeps its own wardrobe.** The hosted site starts empty. On the laptop use Settings → Export backup, then on the phone
  Settings → Import backup. Type your Gemini key in again on each device (it is stored only in that browser).
- On iPhone, the home-screen app can have separate storage from the same site opened in Safari. Pick one (the installed app) and
  import your backup there.
- The URL is public but holds no data: a visitor sees an empty app and would need their own Gemini key. Don't share it if you
  don't want others using it.
- To update after code changes: rebuild and upload `dist/` again. The app picks up the new version the next time it is opened online
  (close and reopen it once or twice).

## Scripts

- `npm test` runs the unit tests (colour detection, Gemini client, classification parsing, outfit validation/retry, weather, wear history).
- `npm run typecheck`, `npm run build`.

## Notes and limits

- **Data lives only in this browser on this device.** Use Settings → Export backup regularly.
- **Privacy:** on the free Gemini tier Google may use submitted content to improve its products. Use a paid-tier key if you
  do not want that. Original photos are never stored or sent in full size; only the cutout (max 1024 px) is kept.
- **WebGPU** needs a secure context: `localhost` or HTTPS. Over plain HTTP on your LAN, background removal falls back to
  slower WASM (or is skipped).
- Background-removal model default is `briaai/RMBG-1.4`. Check its licence before any commercial use.
- **Background removal troubleshooting:** Settings → **Test background removal** runs the whole thing on a sample image and, if it
  fails, lists the reason for every loading method it tried. The add-clothes log also shows the reason next to "(background kept)".
  RMBG-1.4 is loaded with `AutoModel` + an explicit preprocessing config because the simple background-removal pipeline rejects its
  model type ("Unsupported model type"). First use downloads about 176 MB (cached after that); a smaller 8-bit version is tried
  automatically if the full one fails (e.g. a phone running out of memory). Expect several seconds per photo on WASM, faster with
  WebGPU. If you change the model name in Settings, models other than RMBG use the stock pipeline.
- Weather: Open-Meteo (free, non-commercial, attribution required).
- The production build leaves out the ~27 MB ONNX `.wasm` that Vite would otherwise bundle: transformers.js loads it from the
  jsDelivr CDN at runtime anyway. That keeps the build around 1 MB, under Cloudflare Pages' 25 MiB per-file limit. Background
  removal therefore needs internet the first time (CDN + model download); if it fails the original photo is used.
- Stylist sends your wardrobe as text (not images). Every item id in a result is validated against your wardrobe, and one
  automatic retry fixes missing shoes, unknown ids, etc.
- Not built yet: collections, analytics, trend research, shopping, virtual try-on, cloud sync.

## v0.11.1: product link fallback, day notes, Google Calendar

- **Product link failures** now show the real reason (Gemini's retrieval status). Amazon always blocks automated readers, so Amazon links show a heads-up. After any failure a "paste the product details instead" box opens: copy the title/description/price from the page, Gemini reads the text (no page fetch), you add a photo.
- **Calendar**: type what's on for any day in the Plan week ("client dinner 7pm"). Typed notes are yours and are never replaced by an import. The `.ics` file import moved under "Advanced".
- **Google Calendar connection** (read-only, primary calendar, next 90 days):
  1. Google Cloud Console: create a project and enable the Google Calendar API.
  2. OAuth consent screen: External, add yourself as a Test user, leave it in Testing.
  3. Credentials → OAuth client ID → Web application; add this site's address under Authorized JavaScript origins (Settings shows it).
  4. Paste the Client ID in Settings → Google Calendar, then press Connect in Plan.
  Limits: you will see an "unverified app" warning (it's your own app); the access token lives in memory only, so you sign in again after a reload; pop-ups must be allowed; event titles/places for a day go to Gemini when you press "Style this day". Google's menu names change; the Settings page has the current steps.

## v0.11.2: "Style this day" fixes
- Restyling a day now tells the stylist the plans changed and rejects a result that reuses the current top/bottom (one retry; if there is no alternative the look is kept with a warning shown on the day).
- A day whose calendar entries changed after its look was styled shows "The calendar for this day changed…".
- If the full request comes back empty, the app retries once with only the essentials (weather + that day's events). Cross-day variety is a soft preference; repeated pieces are still flagged by the planner.
- Errors appear on the day that failed and say why ("Gemini returned no looks at all" / "none of the pieces it chose could be matched to your wardrobe").

## v0.11.3: no repeated pieces across days, one-click Google sign-in

- "Style this day" now rejects a look that reuses a top, bottom or dress already planned on another day (up to two re-asks naming the banned pieces). If the wardrobe has no alternative, the look is kept and the day shows "Reuses X, already planned on another day".
- **One-click Google Calendar for other people (owner does this once, free):**
  1. console.cloud.google.com → create a project → APIs & Services → Library → enable "Google Calendar API".
  2. OAuth consent screen / Google Auth Platform: External, app name + your email, add the scope `calendar.events.readonly`, leave it in **Testing**, and add each person's Google email under **Test users** (up to 100).
  3. Credentials → Create credentials → OAuth client ID → Web application. Authorized JavaScript origins: your deployed site address (and http://localhost:4173 for local use).
  4. Copy the client ID and build the site with it: `VITE_GOOGLE_CLIENT_ID=<id> npm run build` (on Cloudflare Pages: Settings → Environment variables → `VITE_GOOGLE_CLIENT_ID`, then redeploy).
  5. People then press **Connect Google Calendar**; Settings no longer asks for anything. They see Google's "hasn't verified this app" screen once (Advanced → Go to … → Allow). Anyone not on the Test users list is refused by Google.
  A client ID typed into Settings (Advanced) still overrides the built-in one. The ID is not a secret.

## v0.12: trends and product options, both from Google Search with sources

- **Home → What's trending**: one Gemini call with Google Search grounding. Returns up to 5 trends (what it is, how to wear it, what to look for) plus the web pages the search used. Your wardrobe is not sent. "Try it with my clothes" fills the Stylist. Saved on this device until you refresh.
- **Insights → each gap → Find specific options**: grounded search for up to 5 real products across budget / mid-range / premium, with price exactly as shown in results ("price not shown" otherwise), and the pages used. Prices and stock are unverified; open the source first.
- Both need a Gemini model/plan that allows Google Search; if not, the error says so. Search-grounded calls may count against a separate quota on the free tier.

## v0.12.1: add unmatched pieces from an outfit photo

In Plan → Log from photo, pieces the matcher couldn't find in your wardrobe now get an **Add to wardrobe** button when the stylist could locate them in the photo (same single Gemini call as before; it now also returns a box for each). The piece is cut out of your photo (background removed, original kept if that setting is on), named and typed from the description, colours read from the pixels, marked "review", and ticked as worn in this photo. No extra Gemini call. Pieces it couldn't locate say so; photograph those in Add clothes.

## v0.13 UI redesign
- Pastel pink / plum theme (tokens in `src/index.css`), Playfair Display + Dancing Script fonts.
- Phone: 5-tab bottom nav (Home, Wardrobe, Stylist, Saved, Profile). Plan and Insights open from tiles on Home with a back arrow. Desktop keeps the top nav with all 7 tabs.
- Stylist: mood tiles, "describe it" box with send button, one look at a time with a "1 / n" pager on phones.
- Optional hero image: drop `public/art/hero.webp` (hidden if missing). Mood tiles use gradients, not photos.

### v0.13.1 Home rework
Home is now: greeting + "What are we dressing for?" + Create my look, occasion tiles, style inspiration carousel (your favourite aesthetics first; tap to open the Stylist with it selected), trends card, recent-looks carousel (flat-lays of your own pieces, heart = save), "Give these pieces a second life", a trip-coming-up card (trip within 30 days) and a "Your week, styled" card. Wardrobe numbers moved to Insights; Plan and Insights are reachable from Profile on phones. Photos are optional: add `public/art/hero.webp` for the hero.

### v0.13.2 Home collections
The four Home tiles are now collections: Work Days, Dinner & Evenings, Casual Weekends, Date Night (`src/lib/occasions.ts`). Tapping one opens your newest *saved* look whose occasion/name matches (with a 1/n pager). With none, it asks "Would you like to create one now?" and builds one from your wardrobe (saved into the collection). With too few pieces (no dress, or no top + bottom) it asks you to add clothes instead. Adding/renaming/reordering collections is not built yet.

### v0.13.4 Style inspiration collections
Inspiration cards now work like the Home collections: tap one to open your saved looks whose aesthetic contains that name (newest first, no repeats), or be asked to create one. Tap "Edit" (or the dashed "+") on Home to reorder, replace, remove or add cards (max 12; custom names allowed; "Reset to defaults"). The list is stored in settings (`inspirationCards`); until you edit it, your profile's favourite aesthetics come first.

### v0.13.5 fixes
- Creating a look for a collection/inspiration card now tells the stylist about all your saved looks, so each card gets a different outfit when the wardrobe allows (a repeat is kept only as a last resort, with a note).
- A stylist miss ("no usable outfits") is retried automatically (up to 3 tries) and is no longer reported as "add more clothes"; that message only appears when the wardrobe really lacks a dress or top + bottom. Errors have a Try again button.
- Back from a collection returns to Home scrolled to the card you opened.

### v0.13.6 Photo quality
- New photos are worked on at 1600 px, stored at up to 1400 px (WebP 92%) with 512 px tile thumbnails (was 1024 / 85% / 320), so wardrobe tiles stay sharp on phones.
- Lighting is evened out from the photo's backdrop (`src/lib/lighting.ts`): a neutral light backdrop is brought to a clean light level (max +40% exposure, mild cast correction). Garment colours are never used as the reference, so black stays black. Dark or coloured backdrops are left untouched.
- Cutout edges are cleaned (fuzzy mask edge snapped) and trimmed with a little padding.
- Transparent areas show a soft solid theme tint instead of the checkerboard.
- Settings → originals → "Refresh photos" re-cuts existing pieces from their kept originals with all of the above. Pieces with no kept original can't be improved.
- Background removal stays ON by default in Add clothes. If the model can't load on a device, the original photo is kept (now with the lighting fix).

## v0.13.7 — stickers and photos on Home cards, editable occasion cards
- Every Home card (the four occasion tiles and the style inspiration cards) shows a big sticker above its name. Starting stickers: 💼 🍷 ☕ 🌹 and one per default aesthetic.
- Tap "Edit or add cards" above the occasion tiles to add, rename, reorder or remove occasion cards. Tap a card's sticker button to pick from the grid, type or paste any emoji (use your keyboard's emoji picker), or upload a photo (used as the card's picture). Reset to defaults also resets stickers.
- Renaming a built-in card keeps its look-matching rules; your own cards match saved looks by their name's words. Maximum 12 cards each.
- Stickers and photos are stored in this browser only (localStorage `stylemuse.cardart`), like the card lists. They are not in the backup export.

## v0.13.8 — label pills and Stylist quick ideas
- Home card names now sit on the same white pill whether the card has a sticker or a photo (white text on a light photo was unreadable).
- Stylist "mood" tiles replaced by small quick-idea chips with fixed default stickers (not editable). They only fill the box; nothing runs until you press Style me.

## v0.13.9 — one styling request on the Stylist page
- "Select your vibe": six multi-select tiles (Chic, Casual, Elegant, Sporty, Parisian, Date Night). Selecting only selects the style; it no longer fills the text box. "Clear all" resets vibes, text and occasion.
- One optional text box; the send button, the prompt shortcuts and the separate aesthetic chip block are gone.
- "Refine your style": Occasion, Looks (1-5), extra aesthetics (removable chips + "Add more", excluding the six vibe styles), Weather (Any / Today / Tomorrow / In 2 days), and the rotation setting.
- "Your styling request" summary and a single "Style Me" button.
- Casual and Date Night add a short hint to the request (their styles alone don't say it). Style names map: Casual=Effortless Chic, Sporty=Sporty Chic, Date Night=Romantic.

## v0.14.0 — look result as a lookbook
- Bigger pieces: tops, bottoms, dresses, outerwear and shoes are large tiles; accessories sit in a smaller strip. A heart in the header saves the look.
- "Why it works" shows up to three short reasons with ticks; "How to style" shows tip cards; the suggestion text is one italic line.
- "Complete the look": each optional accessory is a card. If you own something that fits (and the look has none of that kind yet) it shows your piece with "Add to look"; otherwise "Not in your wardrobe" with photo and shop searches (plain searches, not products).
- "Try it differently" (Stylist only): four aesthetics for the same pieces. One model call per tap; the new look appears next to the original.
- Elevate: a small Before strip, the After preview, and "What changed" chips. Styling moves and hair and makeup are cards.
- Not built: AI-generated outfit pictures (never shown as the user's garments), product photos for suggestions.

## v0.14.1 — Saved looks as cards
- Saved Looks is a grid of compact cards: flat-lay of the pieces, name, style and occasion, and "Worn n×" or the collections it is in.
- Tap a card to open the full look (all notes, Elevate, wear log, collections, notes box, Delete). "Saved looks" arrow goes back. Collection filters and management stay on the list.

## v0.14.2 — look page like a magazine page
- Compact header: favourite heart, "3 pieces", "Worn 2 times". Saved, Favourite and Worn are now three separate states (Favourite is new, shown on cards, with a Favourites filter in Saved; it also counts as a liked look for the stylist).
- "Your outfit": bigger photos, two-line names, a tick for pieces from your wardrobe, a quiet swap icon, tap a piece for its details. "Edit outfit" reveals remove and "+ add piece".
- "Why it works" shows one sentence with Read more. Style tips are small icon tips.
- Elevate is a feature card with the verdict and "See transformation".
- Sticky action bar: I wore this, Save look, Save as image, and a More menu (More like this, Not for me, Delete in Saved). Collections and notes sit in a collapsible section in Saved.

## v0.15.0 — Settings and navigation refactor

UI and navigation only; no stored data or setting values change.

- **Home** has a location pill (📍 city ⌄) that opens a small editor: use my current location, search a city, type your own, and a "use my location for weather recommendations" switch (`weatherEnabled`, default on; affects Home, Stylist and Plan weather). "Plan your week" and "Your insights" are now dashboard tiles; the old bottom banner became a My Style Profile row.
- **My Style Profile** screen (from Home, Stylist and Settings): aesthetics, colours, comfort and fit, budget, extra preferences.
- **Plan** now holds the Google Calendar client ID setup.
- **Wardrobe → Photo settings**: background removal model, keep originals, refresh photos, delete originals, test background removal.
- **Settings** is a short list of grouped cards: links to My Style Profile and photo settings, AI configuration (Gemini key, model, request interval), Data management (export/import backup, Reset preferences, Delete all data).
- Current location is stored as "Current location (lat, lon)" because Open-Meteo has no reverse geocoding.

## v0.16.0 — Plan redesign

- **Plan** has a header with a calendar icon (opens the calendar sources panel: typed notes, .ics, Google Calendar and its client ID setup), three tabs (This week, Trips & packing, Log from photo), a compact weather and location strip (the location pill opens the same editor as Home), and no Quick Actions section.
- **Weekly timeline**: date on the left; a compact card per planned day with thumbnails, occasion pill, look name, piece and wear counts, and "I wore this" (today) or "View look" (other days). Tap a card to expand the day: calendar events and notes, View look, Change, Style this day, Save look, Clear. Empty days are a dashed "+ Plan this day" (with their events listed). A small Style Insights card links to Insights; its sentence is computed from your plans and wear log (no invented percentage).
- **Plan this day** bottom sheet: occasion chips (Work, Dinner, Date Night, Casual), then Choose from wardrobe (the default; saved looks first, occasion matches first), Get AI suggestion (one Gemini call, uses weather, calendar and pieces already planned) or Create new look (opens the Stylist with the date and occasion filled in and a "Plan for <day>" button on the result), optional notes, Save for <day>. `PlanDay.occasion` is a new optional field.
- **Trips & packing** is a dashboard: featured upcoming trip with outfits planned and packing progress, My trips cards with a status (Not started / Planning / Packed), a Packing tips card, and "+ New trip". Tapping a trip opens the existing trip detail screen with a back button. There are no destination photos (tiles use gradients and emoji).

## v0.17.0 — Insights redesign, calendar icon fix, trip looks

- **Calendar icon** on Plan now works on all three tabs (the panel opens above the content and the icon toggles it).
- **Trip looks use the shared look detail.** Each day in a trip has "Open look · style and elevate". It creates a look record once (stored as `TripOutfit.outfitId`) and opens the normal `OutfitCard`, so Elevate, Save, favourite and the rest work. **Trip outfit completion:** when a trip look changes (for example "Add" in Elevate), the day's pieces follow it and any new owned piece is added to the packing list; the list header shows a progress bar and percentage. Pieces removed from a look stay on the list (another day may use them), and "consider bringing" items you don't own are never added.
- **Insights** is rebuilt around five visual sections with a 7d / 30d / 90d switch: wardrobe at a glance (pieces, outfits worn, most-worn category, utilisation ring), style personality (donut from looks you saved or liked, needs three or more), most-worn pieces (photo row with wear counts; tap to style that piece), outfit habits (repetition ring, favourite colour swatches, top categories) and wardrobe opportunities (the gap analysis as cards with "Find similar pieces" and "Explore options"). Every tile opens a detail sheet with the full numbers (value, never-worn list with "Style this", combinations, category bars). Not enough data shows a short prompt instead of empty charts.

## v0.17.1 — curated trends matched to your wardrobe (no search needed)

The "search trends" button failed on every press. Google Search runs on its own quota, and Google's pricing page lists it as "Not available" on the free tier for the current Gemini 3.x models; the 2.5 models that still had a free allowance are closed to new keys. So live trends cannot work on a free key. The Trends card now works without it.

- **Curated trends** (`src/data/trends.ts`): 8 current trends (fur-trimmed coats, loose jeans, colour is back, animal print, plaid, waist belts, skirts, rich fabrics), each with how to wear it, what to look for and the pages it was based on. Checked 2026-12-14 (`CURATED_AS_OF`). No key, no search, no network.
- **Matched to your wardrobe** (`src/lib/curatedtrends.ts`): each trend counts the pieces you own that fit (category plus whole-word terms across name, type, material, pattern, fit, colour and tags). Trends you can already wear come first, with thumbnails and "Style it with my clothes", which opens the Stylist with the trend and your pieces in the request. Trends you have nothing for say what to look for, with a shopping search link.
- The card shows 3 trends with "Show all 8". After 100 days it warns the list may be out of date.
- **Refreshing the list:** edit `CURATED_AS_OF` and the entries in `src/data/trends.ts`, rebuild, deploy.
- **Live trends stay as an optional button** ("Check live trends", needs a key with billing enabled for search). A failed search no longer hides anything, and a 429 now explains that search has its own quota.
- **Search model** setting (Settings → AI configuration): optional, blank = the main model; used only by live trends and product options.
- Tests: 232 unit (13 new in `curatedtrends.test.ts`, 4 in `searchmodel.test.ts`); e2e `test_v142.py` (16) covers the curated card with no key, matching, Style it, the search model and the 429 message; all earlier suites pass.
- Not verified: live search against real Google; whether the trend list matches how you or your wardrobe tags actually word things (matching is by words in item names and details, so untagged items won't match).
