# Read&Write 1.2.23 — Final Version

Update the existing unpacked folder, rather than installing a second copy. Reload at chrome://extensions and refresh open Docs once.

Displayed 1× now uses native rate 0.6. Precise word highlighting follows real voice word events: yellow reading context and a dark-blue current word. Voices without word timing keep yellow context, not guessed blue words. While Vocabulary is open, selected words search automatically. The typing box and Search stay at the top. Highlight replaces the extra Add to Notes button and offers pink, yellow, blue, and green. Click a color again to remove the highlight, or choose another color to change it. Typing Notes and existing notes are preserved. Docs highlight quotes are saved locally; Docs color overlays last until reload and do not edit the document.

Docs site access preloads selection capture before opening the toolbar. The already approved broad debugger permission remains required for direct Docs typing. No feature-enable or Connect step is needed. Chrome installation/microphone approval and Google Docs editing rights still apply. See the versioned verification report.

# Read&Write Reimagined

## Current release — 1.2.11 (AI off)

Read Aloud uses short natural phrases instead of separate speech requests for every word. Native word boundaries drive highlighting when available; otherwise highlighting is estimated and freezes while paused. Stale completion/error callbacks cannot replay or skip phrases. Duplicate Docs drawing layers at the same word position are ignored, not legitimate repeated words in the text.

Vocabulary Search also uses a newly highlighted word when its panel is already open. Highlight the word and click **Look up word** without retyping. Opening Vocabulary Search with a selection still looks it up automatically; typing a different word remains optional.

The existing pastel design and layout are unchanged. Highlight a word and click **Vocabulary Search** to look it up immediately; without a selection, type a word and click **Look up word** or press Enter. Results are brought into view with no “I Understand” acknowledgement.

Read Aloud reads rendered text currently in the viewport, or the visible part of a selection. It skips document metadata, author/date metadata, navigation, hidden text, and offscreen content. Move to another part of the page and activate Read Aloud again to read that visible text. Each word is spoken and highlighted from actual utterance start/end events; no word-boundary events or guessed timing are required. The visual overlay is independent of the website's highlight styles. Word-by-word playback can sound less fluid than continuous speech.

Voice to Text retains the cursor/selection in a webpage text field or editable area when you open its controls and inserts there. Moving the cursor while listening updates the destination. If no safe editable destination and caret remain available, text stays in the transcript rather than being appended somewhere unexpected.

### Separate Google Docs build

Google Docs is a canvas editor, not an ordinary webpage. The separately approved **Docs typing build** declares Chrome's **required debugger permission** and a document-start script limited to `docs.google.com/document/*`. The standard build does not request either capability. Chrome does not support debugger permission as optional.

In the Docs build, reload the Google Docs tab after installing/updating so visible text drawing can be captured. The adapter observes drawing without changing rendering, impersonating another extension, downloading the document, or sending its text to a server. It also uses existing accessibility labels when available. Unsupported canvas rendering must produce an explicit error, not read menus in place of the document.

For dictation, place the cursor in an editable Google Doc and click **Voice to Text**. The Docs-ready download readies that document automatically and starts dictation; there is **no Connect button, setup tab, feature-enable toggle, or per-document confirmation step**. Start/Resume also readies the document automatically. Only trusted user clicks can start Docs dictation; installing the extension or a website-generated click does not start the microphone.

This path sends native typing into the Docs editing iframe, not Notes or the transcript. It attaches only for each insertion and detaches afterward. Authorization remains scoped to this browser session and document tab. Chrome's underlying debugger permission is broad; code-level checks are not a site-restricted browser permission. To remove that permission, uninstall the Docs-ready build and use the standard build.

Chrome still requires one-time extension installation approval and microphone permission when needed, and a Doc must allow editing. Downloading a ZIP alone cannot install a Chrome extension or bypass those browser/document permissions. No AI setup is needed.

Use a disposable Doc first. A local Docs-origin fixture is not proof of live Google Docs editing or cloud persistence. See the accompanying verification report for what was actually checked in this release.

The current report is **VERIFICATION_1.2.11.md**. Prior actual-Doc insertion and cloud persistence were verified using a controlled final dictation result. Manual Docs setup remains removed. Physical microphone transcription and audible playback remain unverified.

The Docs test build now checks visible Google Docs view-only controls before starting dictation and before sending each phrase. A known view-only document produces an explicit access explanation and does not start the microphone or report successful typing. Native command delivery is described as “Sent dictation,” not proof of a saved document edit.

Update the existing unpacked extension folder, click **Reload** in `chrome://extensions`, and refresh open webpages. No AI setup is needed.

A Chrome Extension (Manifest V3) with reading and writing tools beside your webpage and a separate dashboard for settings and secondary study tools. **Version 1.2.5 removes AI from the available tools.** Read Aloud, Voice to Text, Typing Notes, and Vocabulary Search remain. Reading, Writing, and Studying category sections stay hidden. No AI connection token or AI backend setup is needed. Development and production AI access are disabled.

This release replaces the earlier v1.2.4 private adult AI-on download and includes the latest merged toolbar fixes. Reload the extension and refresh existing webpages after updating; already installed older copies cannot be updated by downloading a ZIP alone.

## Load it in Chrome

1. Download the extension ZIP and extract the `read-write-extension` folder.
2. In Chrome, open `chrome://extensions`.
3. Turn on **Developer mode**.
4. Choose **Load unpacked** and select the `read-write-extension` folder (the folder containing `manifest.json`).
5. Pin the Read&Write extension icon. Open a regular webpage and choose **Show / hide floating toolbar** from the popup.
6. Open the launcher and select Read Aloud, Voice to Text, Typing Notes, or Vocabulary Search. The chooser closes immediately; the independent workspace stays available. Drag the launcher to move it. AI is hidden in this build.
7. After replacing an older unpacked build, reload the extension and the webpage before testing the updated toolbar.

Chrome restricts extensions on some pages, including `chrome://` pages, the Chrome Web Store, and certain protected documents. Test on a normal webpage.

## Test this stage

1. From the workspace root, run `pnpm test:extension`. It runs the local writing-tool and dictionary data checks, then launches a fresh Chromium profile to verify toolbar injection, show/hide, category and tool navigation, deactivation, movement, and saved-state restoration. Set `CHROMIUM_PATH` if Chromium is not at the environment's default location.
2. The browser test uses an isolated unpacked copy with host access limited to its temporary local test page. It does not change the shipped extension's `activeTab`, `scripting`, and `storage` permissions.
3. Load the unpacked folder in Chrome, open a regular article, and reload the page.
4. Select part of the article and choose Read Aloud. It starts immediately. Adjust voice/speed in its on-page controls, test pause/resume/restart/stop, and reopen the chooser without stopping playback.
5. Open Writing and type `I want to` to see local suggestions. Insert one with a mouse click or Alt+1, then turn predictions off and on.
6. Type `i definately could of use teh tools` and choose Check It. Review the highlighted preview; apply one suggestion and dismiss another.
7. Focus a normal webpage text field and select Voice to Text. Read its browser speech-processing note, allow microphone access if prompted, dictate a short sentence, pause/resume, and stop. With no usable field, test the editable transcript fallback.
8. Compare the original and simplified text, copy the result, then run Key Sentences and test a sentence copy action.
9. Select a sentence on the article and test Highlighters and Collect Highlights. Open More Tools → Collected Highlights to copy, recolor, remove, and export it.
10. Test Screen Masking: turn it on, adjust position/height/color/transparency, select text through the mask, then turn it off.
11. Open Saved Words to search, add a note, change its collection, remove an item, and export the list. Use Settings to test font, spacing, text size, and high contrast.
12. Follow `FLOATING_TOOLS_TESTING.md` for Notes persistence, floating Vocabulary Search, AI request consent, minimized controls, and the full five-tool checklist.

## AI configuration — OFF for the cohort build

**Use `AI_TESTING_CONFIGURATION.md` for the complete enable/disable procedure.** Keep `scripts/feature-config.js` set to `aiAssistantEnabled: false` and both backend environment settings `AI_ASSISTANT_ENABLED` and `AI_ADULT_TESTING_APPROVED` off. This hides AI and blocks AI network requests. An API key or the old student-safety flag does not enable it.

The remaining connection details apply **only after** a responsible adult has reviewed provider/account/privacy/testing procedures and independently verified each invited tester is **18+**. Do not make live AI public or distribute the AI-enabled copy to the TKS cohort. A checkbox is not age verification; a future teen version needs a separate review.

The approved connection is direct OpenAI through `artifacts/api-server`, not Replit AI Integrations. OpenAI bills the backend owner's API account. The built-in Replit integration setup was unavailable; the user approved this alternative.

1. Configure `OPENAI_API_KEY` and `SESSION_SECRET` in the backend project's Secrets. Never place the OpenAI key in the extension.
2. Start the existing API Server workflow. Use a reachable HTTPS backend address; the workspace preview is for development and is not a production service.
3. Only after the review and backend approval, the operator runs `pnpm --filter @workspace/api-server exec node pair-assistant.mjs --reviewed-adult` privately for each independently verified adult. This refuses to issue a token while either backend gate is off. Treat issued tokens as sensitive; do not commit or share them publicly. They expire in 7 days. Rotating `SESSION_SECRET` revokes all tokens. Legacy non-adult-test tokens are rejected.
4. In the on-page AI Assistant, choose **Connection settings**. Enter the HTTPS backend origin and connection token. Allow Chrome access to that backend only. The token stays in trusted extension session storage, inaccessible to webpage content scripts; reconnect after quitting Chrome. The backend address alone is saved locally.
5. Return to the webpage. Enter or select text, choose Explain, Simplify, Summarize, or Vocabulary, review the exact text, then choose **Send to OpenAI**. Cancelling makes no request. Editing invalidates confirmation. Every request and retry requires a fresh confirmation.

Only the confirmed text and chosen action go to `/api/ai/assist`; no page URL or surrounding content is included. The backend adds its study instruction and sends the text to OpenAI using `gpt-5.4-mini` with API storage disabled. It does not save or log text/results, and responses use `Cache-Control: no-store`. Hosting infrastructure may process network metadata and OpenAI's API policies still apply; this is not a zero-retention guarantee.

Results and the original passage remain in the on-page workspace through tool switches and minimizing, not in the dashboard or backend. Reloading/closing the webpage clears them. Results are labeled AI-generated and can be wrong. Errors never substitute local or invented output. No automatic retries are made. A request already sent cannot be recalled by closing the panel or disconnecting.

Abuse controls: signed 7-day tokens, one concurrent request and 20 requests/hour per token, plus 200 requests/day across this server process. Counters reset on server restart and are not a durable billing cap; also set spending limits with OpenAI. Do not scale to multiple backend processes without a shared limiter. Each submitted passage is limited to 12,000 characters. The server times out after 45 seconds; the extension after 55.

### Adult-only initial test and safety

AI is hidden and unavailable by default. Both backend gates and a separately enabled extension copy are required after appropriate review. `AI_STUDENT_SAFETY_APPROVED` no longer unlocks live AI. Do not enable any gate merely to bypass a connection error. See `AI_TESTING_CONFIGURATION.md`; `AI_CONNECTION_REVIEW.md` records the earlier investigation and is not authorization for live testing.

The initial live test is restricted to privately invited, independently operator-verified adults aged 18+. There is no public signup or self-service age checkbox. The code does not perform identity verification; if private adult access cannot be enforced appropriately, leave it off. A future teen-facing version requires separate provider under-18/privacy/safeguards review. Input and output screening remains fail-closed, but cannot guarantee safe answers.

Students can choose **Report unsafe result**. This sends only its random request identifier to the authenticated backend, not the passage or AI reply. The server temporarily retains random request/token identifiers for up to 24 hours to authorize reports, and records text-free safety events in its operational logs. Reports are idempotent and linked to the connection token that received the result. This does not upload conversations or silently collect evidence.

Before distributing adult-test tokens, the operator must complete independent eligibility verification, disclose AI use, and establish a responsible person and concern/revocation procedure. Reports contain no passage/reply text and are not continuously monitored or an emergency service.

This implementation does not certify legal compliance or provider retention arrangements. No under-18 access is authorized by this initial test.

Run `pnpm --filter @workspace/api-server run test:assistant` for backend checks with explicit OpenAI fixtures. `pnpm test:extension` includes consent/state browser checks and transport failure checks with fixtures. These never send student text to OpenAI.

## Extension foundation

- The popup can show or hide the floating launcher on the active webpage, or open the dashboard.
- The collapsed launcher is draggable and its position is saved locally.
- The shared build shows only Read Aloud, Voice to Text, Typing Notes, and Vocabulary Search. Reading, Writing, and Studying category sections are hidden from the floating chooser. Their supporting code and the separate dashboard remain intact. AI remains hidden and disabled.
- Choosing a primary tool immediately starts speech/recognition or opens its workspace. Closing/reopening the chooser does not interrupt the workspace. Minimized workspaces and active speech have independent restore/stop controls.
- Notes survive switches in memory and persist between sessions after Save. Read Aloud and microphone sessions are not automatically restarted after page reload. The launcher position and secondary-tool preference persist in Chrome storage.
- Use the workspace minus button to minimize without stopping; use its close button to deactivate that workspace. Closing Notes preserves its draft during the current page session.
- Features that are not implemented are marked **Coming Soon** and cannot be selected. The floating AI Assistant uses the separately configured secure backend; older secondary dashboard AI tools remain unavailable.

## Phase 2 work completed so far

- Read aloud supports start, pause, resume, restart, stop, saved speed, and browser-provided voice selection. Sentence progress is shown when the browser provides boundary events; page text itself is not modified for highlighting.
- Simplify Text shows the original and a local result, with copy support. It changes a limited set of phrases and vocabulary and splits some semicolon-linked clauses; it does not understand or verify meaning.
- Key Sentences ranks sentences using local word frequency and simple position weighting, explains the heuristic, and offers copy and in-dashboard highlighting.
- Voice to Text uses browser speech recognition when available, retaining the last eligible page input/textarea cursor and supporting contenteditable where possible. Password/read-only/disabled inputs are excluded; otherwise an editable transcript is available. It does not save audio.
- Word Prediction uses a small local phrase map and word list, supports mouse selection plus Alt+1/2/3 and Ctrl+Right, and can be turned off.
- Check It flags a limited set of known spelling, grammar, punctuation, capitalization, and confused-word patterns. Each suggestion can be applied or dismissed. Browser spellcheck may flag other words separately.
- Screen Masking uses a non-interactive overlay with adjustable position, height, shade, and transparency.
- Highlighters and Collect Highlights use Chrome's Custom Highlight API where available. Saved items include source and date; the dashboard supports copy, recolor, remove, and CSV export.
- Saved Words supports search, notes, editable collection names, removal, and CSV export. Definitions and examples are not fabricated.
- Vocabulary Search offers English through Free Dictionary API and Arabic, German, Spanish, French, Indonesian, Italian, Japanese, Dutch, Portuguese, Russian, and Chinese through Wiktionary's experimental structured definition endpoint. Its floating panel identifies the selected source and requires fresh consent for each request. Only the entered word is sent; the provider receives the user's IP address and normal request metadata. The extension does not send the page URL/passage or store lookup results. Coverage varies by language and word. Picture Dictionary remains Coming Soon.
- Settings include dashboard font, text-size, line/letter/word-spacing, and high-contrast controls. Help & Tutorials explains the workflow and current limitations.
- New and existing tools that still need hands-on Chrome testing are labeled **Beta**. Unsupported tools are **Coming Soon**.

## Not implemented yet

- Picture Dictionary needs a connected image source and remains Coming Soon. Dictionary requests depend on the external provider being available; no definitions are fabricated when it is unavailable or has no entry.
- Screenshot Reader needs a real OCR engine. No OCR results are simulated.
- Older secondary dashboard AI passage/vocabulary tools remain unavailable. Use the floating AI Assistant for consent-based AI requests.
- Page highlights restore on the same URL when the saved quote can be found across text nodes, including inline markup and common paragraph boundaries. Restoration does not rewrite webpage markup. Changed or removed text is skipped; matching is exact apart from collapsed whitespace, and duplicate quotes restore to the first match. Navigation, unusual block layouts, or page changes can still prevent restoration.
- The local writing tools are intentionally limited; they are not a substitute for a full grammar or contextual analysis service.
- Speech-recognition availability and how audio is processed depend on the browser. The extension itself does not store audio or send it to its own server.

## What the files do

- `manifest.json` — Manifest V3 entry point and minimal permissions.
- `popup/` — adds or hides the floating launcher and opens the dashboard.
- `dashboard/` — dashboard UI, local writing tools, browser speech controls, and preferences.
- `dashboard/writing-tools.js` — dependency-free local simplification, key-sentence, prediction, and check rules.
- `scripts/service-worker.js` — popup actions, permission-scoped page access, dashboard routes, and local storage.
- `scripts/content-script.js` — floating toolbar, page Read Aloud, selection handling, and local page tools.
- `scripts/floating-tools.js` — persistent five-tool workspace, Notes, dictation insertion, dictionary consent, and honest AI availability.
- `tests/floating-workspaces.test.cjs` — real Chromium UI/storage checks using explicit speech/dictionary service fixtures; does not prove hardware transcription or audible playback.
- `tests/writing-tools.test.js` — automated checks for the local text algorithms.

## Privacy and permissions

The extension uses `activeTab` and `scripting` to add its floating toolbar only after you choose the popup action. Saved words, saved Notes, activity, secondary-tool selection, launcher position, and preferences use `chrome.storage.local`. AI setup requests optional HTTPS host access only for the backend origin you choose; it does not grant access to all websites. AI text is sent only after the per-request confirmation described above, never automatically; no page URL is included. When you confirm and choose Look up word in Vocabulary Search, only that word is sent over HTTPS to Free Dictionary API for English or the Wiktionary REST API for other listed languages. The selected provider can see your IP address and normal request metadata, and its own logging/retention rules apply. Lookup results are not saved by the extension. Browser speech recognition may rely on the browser vendor's speech service; start it only if you are comfortable with that browser behavior.
