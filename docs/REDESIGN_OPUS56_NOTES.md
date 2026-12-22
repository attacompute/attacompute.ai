# Redesign notes, December 22, 2026

Branch `redesign/opus-5-6-20261222`. Static site, no build step.

## Concept

Leafcutter ants cut arcs out of leaf edges and carry the pieces home along a trail. The design uses that literally:

- **The bitten leaf.** The original rust ant-head logo sits in the arc it has just cut. The same bitten edge joins page sections.
- **The trail.** Ants carry leaf pieces along the hero's horizon, and one carries a piece along the "how it works" steps. They move only when the visitor scrolls, so nothing loops on its own, and not at all with reduced motion.
- **Colour.** Leaf green and deep green come from the subject; rust comes from the logo and marks actions and the current seller address.
- **Type.** Familjen Grotesk (display, 19 KB, self-hosted), Funnel Sans (text), DM Mono (code and prices).

The logo files are unchanged.

## Page order

Hero, how AntSeed works, models and prices, track record, trust, first request, questions, contact. All earlier anchors still work (`#stats`, `#models`, `#trust`, `#download`, `#connect`, `#faq`, `#contact`; `/connect/#desktop`, `#cli`, `#gateway`); `#how`, `/connect/#agent` and `/connect/#sdk` are new.

## Models are live only

At Devin's request, no model name, price, ID or count is written into the HTML or `data/snapshot.json`.

- **Source:** `loadModels()` in `assets/atta/data.js` reads `advertised` from AntSeedStats `/sellers/0x6c80…a139/models`. It fills the table, the counts, the maker chips, the model-check claim, the FAQ's free models and the connect examples. A model added on AntSeed appears without a site change; an unfamiliar maker gets its own chip.
- **While loading:** blank placeholder rows and neutral wording ("our models"), with no numbers.
- **If the request fails:** the last list this browser fetched live, up to 7 days old and labelled "Last live list, from …". Without one, "Live model list is unavailable right now" with a link to our AntSeedStats page; connect examples show `MODEL_ID` and say where to find one.
- **Maker names** (`MAKERS` in `models.js`) are only labels for grouping. A chip appears only when the live list has a model from that maker.
- Track record numbers load separately, so one can fail without the other.

## Bugs fixed along the way

- **Totals were counted twice.** AntSeedStats now returns one combined record for both attacompute addresses. The old code added the two responses, showing about double the real total. `assets/atta/data.js` reads the combined record once, and sums only if the API returns separate records again.
- **Copying a model ID did nothing in current browsers.** Those buttons used `command` without `commandfor`, which never fires.
- **Live chart data would have stopped on December 31, 2026** because the end date was hardcoded. It now uses today.
- **The free-model example was out of date** (`minimax-m2.7`). Examples now follow the live free model.
- **iPhones were offered a Mac installer.**
- Private mode was described as enforcing attestation. AntSeed's docs say it limits requests to sellers that advertise it, so the copy now says that, and gives the command that makes the check mandatory.

## Things to know

- New files are in `assets/atta/`, so visitors with cached old CSS are unaffected.
- The old kit (`assets/system.*`, `assets/ui`, `motion`, `layout`, `backgrounds`, `effects`, `moments`, `site`, `fonts/fonts.css`, `fonts/funnel-display-*`) is no longer loaded by any page. It was left in place and can be deleted.
- No inline scripts remain, so the two script hashes were removed from the CSP in `_headers`. Nothing else there changed.
- The browser cache keys are now `attacompute_antseedstats_v2` (track record) and `attacompute_models_v1` (models); the privacy page names both. The old key is removed on visit.
- `data/snapshot.json` has a new shape and is written by `node scripts/snapshot.mjs`. It covers the track record only. The track record numbers in `index.html` are a static copy for visitors without JavaScript; live data replaces them.
- The price list starts in order of requests served here (AntSeedStats `sold`). "Checked" appears only where AntSeedStats reports `SAME`.
- Chart colours differ in lightness as well as hue, and both periods are labelled, because green against rust failed the colour-blindness check.

## Verified

Headless Chrome, served locally with the CSP from `_headers`:

- `/`, `/connect/`, `/privacy/`, `/terms/` and a missing URL at 320, 390, 768, 1024, 1440 and 1920 px: no horizontal overflow. Hero, sections and guide reviewed by eye at desktop, tablet and phone sizes.
- No console errors on the pages (a missing URL logs its own expected 404).
- Live total matches the AntSeedStats API; snapshot fallback works with the API blocked; a simulated two-record API is summed once; content is readable without JavaScript.
- Models: count, names, IDs and prices match the live API response row by row. With the API blocked and storage empty there are no rows, prices, chips or count, and the fallback message shows. A model injected into the API response appears by itself. The cached copy is labelled, and ignored once older than 7 days. The shipped HTML and snapshot contain none of the live model names or IDs.
- Search, maker filter, sorting, "show all", chart ranges, chart tooltip by pointer and keyboard, monthly table, mobile menu and Escape.
- Every copy button puts the expected text on the clipboard.
- All internal links and anchors resolve; all external links on the pages returned 200. Installer links use the same URLs as before.
- No layout shift, and no running animations with reduced motion.

Not tested: Safari and Firefox, a real phone, a screen reader, and running the AntSeed commands themselves (checked against AntSeed's docs or carried over from the previous guide).

Repo checks from the taste skill: `copy-lint` reports 0 failures and 2 warnings. Its layout checker still flags section heights and hero alignment, because it expects every section to be exactly one or two screens tall. This design does not follow that rule.
