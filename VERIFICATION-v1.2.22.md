# Read&Write Reimagined 1.2.22 — changes and verification

## Backup

Before editing, the current source, documentation and tests were copied to
`generated-artifacts/read-write-backup-before-reading-toggle-20261205-211623.zip`.
The previous downloadable 1.2.21 release was retained without modification.

## Causes and fixes

### Clicking an existing website highlight

CSS Custom Highlights do not create clickable DOM elements. The existing color
buttons toggled highlights by exact saved Range endpoints, but there was no
page click handler for removing a colored passage without selecting it again.

The content script now checks clicks against the saved text ranges' live
rectangles while the Highlight workspace is open. Matching records are removed
from storage and from the page. Drag-selecting text, clicks outside the colored
text, and clicks while using another tool do not trigger removal. Google Docs
continues using its existing selection/color-button implementation.

### Reading position and selected text

The prior code stopped speech on exit but did not record speech progress.
Reactivation rebuilt the text from an old selection/caret or the visible page.

The content script now retains a current-page bookmark updated by actual speech
word-boundary events and phrase starts. On reopening, it rebuilds the remaining
speech text and exact word mapping from the verified source ranges. Fresh page
pointer or keyboard interaction takes priority, so selecting different text or
placing a new cursor overrides old progress. Detached or edited source ranges
cannot be used as a saved bookmark. Stale cancelled speech events remain blocked.

This is a current-tab, current-page-session bookmark, not a saved bookmark across
page reloads, navigation, or browser restarts. With voices that provide no word
events, resuming repeats the current phrase rather than guessing its last word.
Text-input reading has no mapped article word ranges and is not given this
article bookmark behavior.

### Tool shutdown

The existing speech-generation cancellation and recognition-session protections
were retained and regression-tested for tool exits. Closing, Back, minimizing,
switching away, and Escape stop active reading/dictation as applicable.

Vocabulary exits now consistently cancel pending automatic lookup timers and
invalidate late replies. A dictionary network request already sent can finish
in the worker, but it cannot update a closed or superseded workspace.
Notes drafts and saved page highlights are deliberately retained on tool exit.

## Files changed

- `scripts/content-script.js`: page highlight click removal, verified reading
  bookmarks and fresh-intent invalidation, including Docs typing iframe events.
- `scripts/floating-tools.js`: Highlight visibility query and vocabulary cleanup.
- `manifest.json`: version 1.2.22; source permissions unchanged.
- `tests/selection-highlight.test.cjs`: click removal, closed-tool protection,
  reading resume and existing source-selection/cleanup regression checks.
- `tests/read-aloud.test.cjs`: added bookmark state to isolated test harnesses.
- `VERIFICATION-v1.2.22.md`: this report.
- Download page: version label and ZIP link updated to 1.2.22; new ZIP added.

The Docs-ready distribution retains the previously approved Docs access and
debugger permission. No AI feature was enabled, and the interface was not
redesigned. The new package includes the current merged source, including the
separately implemented notebook import and history-maintenance work; this repair
did not reimplement or independently verify those complete journeys.

## Verification performed

Passed focused real-Chromium extension integration checks:

- Vocabulary selection lookup, automatic lookup and optional manual entry.
- All four webpage highlight colors; same-color toggle, recoloring and restore.
- Single click on colored webpage text removes its saved record and color.
- Clicking colored text with Notes open does not remove its highlight.
- Notes draft survives switching tools and highlight operations.
- Selected-passage reading, input and DOM cursor reading, and repeated-text
  source mapping.
- Close/reopen resumes at the last speech word event; switching away and back
  resumes at subsequently updated progress.
- New cursor and new selected passage take priority over old reading state.
- Switch, Back, minimize, Close and Escape cancellation; late speech callbacks
  cannot resume reading or restore old markers.
- Docs-origin rendering fixture: selection lookup, highlight toggle, anchored
  scrolling, offscreen hiding, batching, detached-anchor cleanup, replacement
  iframe selection, and explicit missing-geometry errors.

Additional passing automated checks:

- JavaScript syntax for changed runtime scripts.
- Writing algorithms and dictionary provider data.
- Disabled-AI protections and assistant transport consent/privacy.
- Docs typing permission, view-only, tab scope, native insertion routing and
  detach-on-failure checks.
- Canvas-anchor movement, repetition, redraw and detachment checks.
- Notes capture and failed-save draft protections.
- Read Aloud phrase chunking, rate baseline, boundary timing and phrase fallback.
- Dictation close/late-start/late-result protections.
- Action-popup disconnection cancels reading in its original source tab.

Speech and microphone callbacks were controlled. These checks do not prove
audible fluency, physical microphone capture, real Google Docs editing or live
Wikipedia behavior. The Docs page was a fixture, not an actual Google Doc.
The full broad toolbar/drag suite was not rerun for this repair.

## Manual test checklist

1. Export important Notes. Extract the ZIP completely. Replace files in the
   existing unpacked extension folder; do not uninstall the existing entry.
   Reload that entry at `chrome://extensions`, then refresh test pages.
2. On Wikipedia, select a sentence and open Highlight. Apply each color. Click
   the colored text once without selecting it again: it should disappear. Reload
   the page and confirm the removed color does not return.
3. Apply a highlight, switch to Notes and click the highlighted text. It should
   remain colored. Confirm the existing Notes draft is intact.
4. Select a passage and start Read Aloud. It should read only that passage.
   After several words, close the tool; speech should stop. Reopen it without
   clicking the article: it should resume at the last reported word, or at the
   current phrase when the voice does not report word timing.
5. Repeat using Back, minimize and a switch to another tool. Confirm immediate
   shutdown and subsequent resume. Select a different passage or place a new
   text cursor: this fresh position must override the previous bookmark.
6. Check Voice to Text in a disposable text field. Close or switch tools while
   listening: recognition should stop, with no late words inserted afterward.
7. In a disposable Google Doc, check existing selection/color-button highlighting,
   vocabulary lookup and cursor insertion. This version does not claim new
   compatibility for rendering paths that Google Docs does not expose.

## Remaining limitations

- No live Google Docs or physical microphone verification in this repair.
- Word-accurate highlighting and resume depend on native voice word events.
- Reading bookmarks are local to the current injected page session.
- Docs highlight overlays still reset on reload and do not format the document.
