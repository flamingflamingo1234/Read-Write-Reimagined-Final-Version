# Final Version 1.2.21 — targeted bug repair

## Scope

Preserved the existing UI, colors, layout, five primary tools, Manifest V3,
standard source permissions, and disabled-AI configuration. No backend changes.
The Docs-ready ZIP retains the previously approved debugger permission; no new
permission was added for these fixes.

## Connection map inspected

- `popup/popup.js` sends toolbar/dashboard commands to the service worker.
- `scripts/service-worker.js` injects and version-checks the content scripts,
  routes messages, and saves highlights and settings in Chrome storage.
- `scripts/content-script.js` captures webpage and Docs selections, constructs
  source-anchored reading plans, owns speech cancellation, and paints highlights.
- `scripts/floating-tools.js` manages the five workspaces and their lifecycle,
  Vocabulary requests, dictation targets, and Notes state.
- Docs uses `scripts/docs-canvas-bridge.js` for observed canvas word positions
  and `scripts/docs-typing.js` for native insertion, not an ordinary DOM editor.
- Packaging keeps standard and Docs-ready permissions separate. The download
  page serves the exact versioned ZIP, not a different build.

## Findings and changes

### 1. Wrong reading start

Selection, input-cursor and DOM-cursor snapshots could coexist. A collapsed
selection did not invalidate the previous selected range, and a new DOM selection
did not discard an old input snapshot. Toolbar-related selection changes could
also overwrite the intended source. Reopening Read Aloud with identical text
elsewhere did not necessarily start a new source-mapped session.

The relevant snapshots now invalidate each other. Toolbar interaction freezes
the source until the next page interaction. A deliberate Read Aloud activation
starts a fresh session even if the selected text has the same spelling elsewhere.
The fallback remains the existing visible rendered-text behavior, excluding
metadata and unrelated navigation.

### 2. Speech continuing after leaving Read Aloud

Only explicit Stop/close previously cancelled speech. Switching tools, Back,
minimize and Escape could leave it running; the Chrome action popup had no
shutdown connection to the reading tab.

Those exits now cancel speech and invalidate callbacks from the old session.
A popup lifetime port sends STOP_READING to the source tab captured at popup
opening when Chrome disconnects the popup. Toolbar hiding also stops speech.
Late errors from an obsolete session cannot change the new session's status.
The minimize accessibility label now describes its actual reading-stop behavior.
Draft Notes are not discarded.

### 3. Highlighting appearing broken

**Regular webpages:** reproduced in Chrome. The native blue selection stayed
painted over CSS highlights, hiding the user's chosen color. The highlighter now
retains its source Range for color toggles but clears native selection paint.
It also rejects collapsed, detached or changed source text instead of reporting
an invisible successful highlight.

**Google Docs:** separate adapter risks were found: stale selected-word/caret
snapshots; editing-iframe documents losing listeners after reload; and accepting
word objects whose live geometry was no longer available. New page/iframe
interaction resets stale snapshots, iframe load rebinding captures its new
Document, and application requires verified live positions. Missing positions
produce an explicit unsupported-selection message, not a false success.

These are code findings and fixture-tested improvements, NOT confirmation of
the tester's exact failure on a real Google Doc.

## Files changed

| File | Change |
| --- | --- |
| `scripts/content-script.js` | Source snapshot ownership, stale selection invalidation, iframe listener rebinding, visible DOM highlighting, geometry validation, toolbar speech shutdown. |
| `scripts/floating-tools.js` | Stop speech when switching/leaving, fresh explicit reading starts, ignore obsolete errors, expose shared stop method; accurate minimize label. |
| `scripts/service-worker.js` | Popup-disconnect shutdown restricted to this extension's popup and its captured source tab; does not inject to stop absent sessions. |
| `popup/popup.js` | Open popup lifetime port. |
| `manifest.json` | Version 1.2.21 only; still Manifest V3. |
| `tests/selection-highlight.test.cjs` | Real Chromium checks for selection/cursor starts, duplicate-word source mapping, speech exits, native-selection visibility, Docs iframe and missing-geometry reporting. |
| `tests/popup-reading-lifecycle.test.cjs` | Controlled popup-disconnect/source-tab routing checks. |
| `tests/floating-workspaces.test.cjs` | Update former keep-reading expectations to the requested stop behavior; avoid null-equals-null speech evidence after reload. |
| Root `package.json` | Include dictation shutdown, popup lifecycle and selection/highlight regression tests in the standard extension test command. |
| `artifacts/extension-download/src/pages/download.tsx` | Point existing download controls and labels at 1.2.21 without a redesign. |
| Download page `public/downloads/...v1.2.21.zip` | Exact new Docs-ready release. Existing 1.2.20 ZIP retained. |
| This report | Findings, evidence boundaries and manual checks. |

Project memory was also updated to retain the user's new stop-on-leaving rule
and the browser-test limitation around page reloads. No personal data was stored.

## Verification performed

- JavaScript syntax checks for all four changed runtime scripts.
- Real headless Chromium loading the extension: selected text; ordinary caret;
  input caret; moving from an old input cursor to a fresh page selection;
  collapsing an old selection into a fresh cursor; identical words at different
  source positions; exact source-word highlight ranges under controlled speech
  boundary events.
- Speech cancellation on tool switch, Back, minimize, close and Escape; late
  speech callbacks cannot resurrect highlighting. Popup disconnect routing was
  tested with controlled lifecycle events, including early closure.
- Four highlight colors, same-color toggle, recoloring, saved webpage highlight
  restoration, stale duplicate cleanup, and removal of native selection masking.
- Docs-origin fixture: selected-word lookup, overlay toggles, document-anchored
  scrolling, offscreen hiding, batched redraws, detached anchors, new editing
  iframe selection, and explicit rejection when geometry is unavailable.
- Vocabulary selected-word and typed lookup paths with controlled provider data.
- Voice to Text stop/late-result/pending-setup checks with controlled recognition.
- Broader browser checks reached and passed the five-tool workspace and notebook
  checks, including Notes storage/migration/conflict handling and dictation
  cursor insertion with controlled speech services.
- Existing local writing, dictionary, AI-disabled, assistant transport, Docs
  typing, canvas anchors, Notes capture and speech scheduling checks passed.

### Broad-suite status

The whole standard test command is NOT claimed green. Its first run exposed old
assertions expecting reading to continue behind Notes/Back; those expectations
were updated to the user's new requirement. A subsequent broad run reached the
five-tool and notebook checks, then exposed a test harness that had lost its
speech doubles after a page reload. That assertion was made explicit rather than
allowing null-equals-null evidence. The final broad attempt stopped earlier at
the launcher-drag saved-position timeout, which is outside this repair's changed
feature paths. No launcher behavior was changed to make that test pass.

## Remaining limits

- No live Google Docs document was verified in this repair. Docs can render text
  in canvas/worker paths unavailable to the observer. If the extension cannot
  verify word positions, it must refuse that highlight and explain why.
- Docs highlights are tab-local overlays, not formatting written to the Doc;
  colors reset on reload, although saved quotes remain in local storage.
- Actual microphone hardware, native spoken fluency and the browser's physical
  action-popup dismissal still need manual Chrome confirmation. Controlled
  callbacks/port events do not establish those outcomes.
- Exact blue word timing depends on the selected voice supplying word-boundary
  events. Otherwise the existing yellow reading context is used without guessed
  moving-word timing.
- Input/textarea reading can start at its cursor, but it has no DOM word-range
  marker. The page highlighter requires selectable page text, or verified Docs
  canvas geometry; it is not a generic text-input formatting editor.
- Existing unsupported restricted pages and Chrome permission requirements remain.

## Manual Chrome checklist

1. Save important Notes. Extract the new ZIP. Replace the files in the same
   installed extension folder; do not uninstall, re-add or create a duplicate.
2. Open `chrome://extensions`, click Reload on the existing entry, and confirm
   version **1.2.21**. Refresh every website/Google Docs tab being tested.
3. On a normal article, select a sentence and activate Read Aloud. Confirm it
   reads that sentence, not the old selection or page header.
4. Place a real text cursor in an editable passage, then start reading. Confirm
   it starts there. After reading from an input, select webpage text and confirm
   the old input is no longer the reading source. With neither a selection nor
   cursor intent, check that reading starts from visible main-page text.
5. While reading, switch to Voice to Text, Notes, Highlight, and Vocabulary in
   turn. Also test Back, minimize, X and Escape. Speech should stop each time.
   Reopen then dismiss Chrome's extension-icon popup during reading; speech in
   its source tab should stop. Starting again should not overlap older audio.
6. Select webpage text, open Highlight, click each color. Confirm the actual
   text visibly changes color; click the same color again to remove it; choose
   a different color to recolor. Scroll and reload to check ordinary-page
   anchoring/restoration.
7. In a disposable editable Google Doc, test a word, then a different word and
   a multi-line selection. Apply colors, scroll, and check the overlay stays
   anchored or hides if it cannot be verified. If unavailable, record the full
   message and the Doc's paged/pageless mode and zoom. Do not mistake a saved
   quote or fixture result for a working live highlight.
8. Select a word with Vocabulary closed and reopen it, then select another word
   while Vocabulary is already open. Also test typing a word and Search.
9. Type and save Notes, switch tools, reopen Notes, then reload to check saved
   content. Do not intentionally overwrite valuable notes while testing.
10. With microphone permission granted, place the cursor in a disposable input
    and then a disposable editable Doc. Dictate a short phrase, verify its actual
    insertion, and close/minimize Voice to Text to confirm the microphone stops.
11. Under extension Details, inspect Errors. If anything fails, capture the exact
    page, selection method, voice, error/message and screenshot.
