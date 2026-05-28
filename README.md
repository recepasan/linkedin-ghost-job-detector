# 👻 LinkedIn Ghost Job Detector (Beta)

🌐 **English** · **[Türkçe](./README.tr.md)**

> ⚠️ **Beta** — not yet feature-complete. Selectors/parsers may break as LinkedIn
> updates its UI; feedback and PRs welcome.

A Chrome/Edge extension (Manifest V3) that scans LinkedIn job postings and estimates the
probability that the listing is a **ghost job**. UI is available in English and Turkish.

A ghost job = a posting kept open while the company isn't actively hiring: building a CV
pool, brand visibility, perpetually open "evergreen" roles, very old / reposted, vague and
impersonal listings.

## How it works

Two layers of analysis:

1. **Heuristic — default, free, instant**

   Data is collected from three sources, in order of reliability:

   - **(Best) LinkedIn Voyager API response.** When a job is opened, LinkedIn itself fires
     a `/voyager/api/graphql?...JobPostings...` request. `interceptor.js` (running in the
     page's MAIN world) patches `fetch`/`XHR` and captures this **clean, structured JSON
     response**, then forwards it to the content script. No auth/csrf/queryId is
     impersonated — we read LinkedIn's own request. From it we get precise fields:
     `listedAt`, `originalListedAt`, `expireAt`, `closedAt`, `repostedJob`, `jobState`,
     full description text, `suspendReasons`, `posterId`, and more.
   - **Embedded voyager JSON model** in the page HTML — fallback if the API isn't captured.
   - **Rendered DOM** — for signals that only live in the UI (applicant count, "actively
     reviewing applicants" badge) and as a last-resort fallback.

   The JSON's **absolute timestamps** are far more reliable than relative phrases like
   "3 weeks ago" (no save-time/timezone ambiguity); when available, they take precedence.

   Signals that **increase** ghost likelihood:
   - `suspendReasons` / `trustReviewDecision` populated (LinkedIn flagged it) — strongest
   - Listing age (precise calc from `listedAt`; thresholds at 8+ / 22+ / 45+ days)
   - Very long listing window (`expireAt − listedAt` > 60/120 days — evergreen hiring)
   - Reposted (`repostedJob` flag or `originalListedAt` gap)
   - Expired (`expireAt` passed) or closed (`closedAt` / `jobState`) but still listed
   - High applicant count yet still open
   - Evergreen phrases ("always hiring", "talent pool", "yetenek havuzu", …)
   - Cliché/buzzword density ("rockstar", "fast-paced", "dinamik ekip", …)
   - No salary information, very short / vague description

   Signals that **decrease** ghost likelihood (live posting):
   - "Actively reviewing applicants" badge
   - Identifiable job poster / reachable hiring team

   Each signal is scored (positive signals subtract from the total) to produce a
   **0–100 ghost score** with reasons listed.

2. **AI (optional) — OpenAI**
   - Click "🤖 Deep AI analysis" and the listing text is sent to OpenAI, which returns
     a score plus a short summary in the selected language.
   - **The extension works fully without an API key** (heuristic only).

## Installation

1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** → select this folder (`linkedin-ghost-job-detector`).
4. Open any LinkedIn job posting (`linkedin.com/jobs/...`). The score card appears in
   the top-right of the page (you can drag it anywhere).

## Enabling AI (optional)

1. Click the extension icon → **⚙️ Settings**.
2. Paste your [OpenAI API key](https://platform.openai.com/api-keys), pick a model,
   click **Save**.
3. Run the AI analysis from the in-page card or the popup.
   - Tick "Run AI analysis automatically on every job" to do it on every job open.

> The key is stored only in your browser (`chrome.storage.local`) and is never sent
> anywhere else. AI calls bill your OpenAI account; `gpt-4o-mini` is the default to keep
> cost low.

## File layout

```
manifest.json          # MV3 declaration, permissions
src/i18n.js            # TR + EN dictionaries and language management
src/interceptor.js     # MAIN world — captures LinkedIn Voyager API responses
src/scraper.js         # Voyager JSON parse + embedded JSON + DOM scrape + merge
src/analyzer.js        # Heuristic scoring (language-agnostic reason objects)
src/ui.js              # Injected, draggable score card
src/content.js         # Flow orchestration + SPA navigation + API message listener
src/background.js      # OpenAI API call (service worker)
popup/                 # Result summary + settings UI
styles/badge.css       # Card styles
```

## Language

The UI supports English and Turkish. Extension icon → **⚙️ Settings** →
**Panel language**. The change applies instantly to the in-page card and the popup; the
language AI responds in changes accordingly.

## Limitations & notes

- **API interception requires Chrome 111+ / modern Edge** (`content_scripts`
  `world: "MAIN"`). On older browsers the API layer is disabled and the extension falls
  back to embedded JSON + DOM scraping.
- **LinkedIn's DOM changes often.** Selectors are written with flexible/text fallbacks,
  but if scraping breaks one day you may need to update the selector lists in
  `src/scraper.js`. API interception largely mitigates this (structural JSON, no class
  names involved).
- **Repost count:** LinkedIn doesn't expose a reliable repost count in its UI, so
  repost is detected as **boolean only** (yes / no).
- The score is a **probability estimate**, not a definitive verdict. Read the reasons
  alongside the number.

## Contributing

Bug reports and PRs welcome. Dev loop:

```bash
git clone <this-repo>
cd linkedin-ghost-job-detector
# chrome://extensions -> "Load unpacked" -> this folder

# Local quick check (same as CI)
node -e "JSON.parse(require('fs').readFileSync('manifest.json','utf8'))"
for f in src/*.js popup/popup.js; do node --check "$f"; done
```

To add a new language: add the code to the `MESSAGES` object in `src/i18n.js`
(e.g. `de: { ... }`), translate all keys, and add an `<option>` to the
`<select id="lang">` in `popup/popup.html`. No other code changes needed.

## License

[MIT](./LICENSE).
