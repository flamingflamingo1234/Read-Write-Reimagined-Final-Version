# Read&Write Reimagined 1.2.23 — selected text and cursor reading

## Backup

The pre-edit extension was preserved in
`generated-artifacts/read-write-backup-before-selection-cursor-v1.2.23.zip`.
The existing download archives were not intentionally replaced.

## Causes and changes

### Selected sentences persisted after Stop/deselection

The floating workspace retained `readingText`, and its Play action reused that
string. The reading bookmark and saved selection snapshot did not identify
whether they represented a selected-only passage or normal article reading.
This could reactivate a sentence after its selection was no longer intended.

Reading plans/bookmarks now identify selection, cursor and default sources.
Explicit Stop discards a selected-only source. Page pointer/keyboard interaction
and observed deselection stop that selected reading session and clear its
cached speech. Play obtains the current source instead of reviving the old
sentence. Internal removal of browser selection paint remains protected: it is
not treated as the user deselecting the text.

Reader-specific selection suppression does not erase the source snapshots used
by Vocabulary or persistent color highlighting. Removing a saved color through
the existing tool also discards any selected-only reading source.

For the Docs adapter, removed selection tiles and cleared typing-iframe
selections invalidate selected-only speech even while the toolbar holds focus.
An exposed iframe selection without verified canvas coordinates can be spoken
as text, but no invented word-position highlight is shown.

### Cursor reading could stop at the title

The previous cursor restriction ended at the closest semantic container, which
can contain only a title. Play also reused its old passage while a reading
session existed, even after the user moved the cursor.

Cursor scope now prefers an enclosing article/main container with prose, or a
following article body when the heading has a separate container. Ordinary
prose/heading cursors still work on pages without semantic article wrappers.
Menus, sidebars and other excluded page content remain filtered.

Play compares the current reading intent with the active source before deciding
whether to resume or replace speech. A fresh selected passage takes priority;
otherwise an eligible cursor starts a range through the remaining article.
Without either, the existing visible-page default is used.

DOM article-cursor reading is no longer cut off at 12,000 characters. It still
uses bounded fluent speech phrases, not one oversized utterance. Existing
default-page, selected-text, text-input and Docs capture limits remain.

### Progress and overlapping speech

Normal cursor/page progress remains recorded from real word-boundary events,
or from the current phrase when the voice supplies no word timing.
Closing/reopening without changing the source preserves verified progress.
Explicit Stop/deselection intentionally discards selected-only progress.
Bookmarks remain current-page-session state, not persistent browser bookmarks.
Generation guards cancel superseded speech and reject late callbacks.

## Changed files

- `scripts/content-script.js`: source lifecycle, article cursor scope, long
  cursor continuation, bookmark metadata and Docs deselection observation.
- `scripts/floating-tools.js`: Play source refresh, reading-intent comparison,
  selected-only Stop and cached-source clearing.
- `manifest.json`: version 1.2.23; source permissions unchanged.
- `tests/selection-highlight.test.cjs`: the changed flows and related regressions.
- `tests/read-aloud.test.cjs`: updated isolated Docs reading-source test context.
- `tests/reported-sites.test.cjs`: current boundary-event expectations and new
  live Wikipedia source/Stop/deselection/title-cursor regression checks.
- Download page version labels and ZIP link; new versioned archive.
- This verification report.

No interface layout, pastel styling, AI configuration or Docs typing permissions
were redesigned. The default package remains the approved Docs-ready build.

## Verification

### Passed on live public Wikipedia DOM

Using a disposable Chromium profile with the extension and controlled speech:

- Selected text was the exclusive spoken source.
- Stop followed by Play returned to normal reading instead of the cached passage.
- Deselecting stopped selected speech immediately.
- A late event from cancelled speech could not queue more speech.
- A title cursor continued into substantive article paragraphs.
- Existing selected-word vocabulary and word-marker boundary mapping passed.

This used the live Tide pool article, not a locally reconstructed Wikipedia page.
Speech callbacks and dictionary responses were controlled; it was not an audible
fluency or external dictionary service acceptance test.

### Passed focused Chromium fixtures

- Title-only main/article wrappers followed by separate article prose.
- Body cursor skips preceding title/paragraphs and continues through later
  sections and offscreen paragraphs.
- Prose cursor on a page without article/main wrappers.
- More than 12,000 characters of cursor-based article speech, including its end.
  This queue check placed a DOM caret explicitly and suppressed redundant
  paragraph paint while draining controlled end events; it did not verify the
  mouse placement or audible playback of that entire long passage.
- Play replaces an already-active source after a cursor change.
- Close/reopen preserves updated normal cursor progress.
- Selected text wins over an earlier cursor/bookmark.
- Stop/deselection clears selected-only text and markers; stale callbacks stay
  inactive.
- All four persistent webpage highlight colors, toggle/recolor/restore,
  click-to-remove, and color toggling after selected-reading Stop.
- Vocabulary selected-word/manual lookup and preserved Notes drafts.
- Read Aloud switch/Back/minimize/Close/Escape shutdown.

### Passed Docs-origin adapter fixtures

- Selected-only reading, Stop/default fallback, selection-tile removal
  cancellation, and continuation from a verified visible caret.
- Exposed iframe selected text without canvas geometry is read instead of
  unrelated page text; clearing that iframe selection stops speech.
- Existing highlight selection/toggle/scroll anchoring, offscreen hiding,
  batching, detached-anchor cleanup, iframe replacement and unsupported-
  geometry reporting.

These were fixtures, not live Google Docs. They do not prove compatibility
with every Docs rendering mode or persistence of real document edits.

### Other passing checks

Read Aloud chunking/rate/boundary/fallback checks; dictation shutdown and
late-start/result guards; Docs typing permission/scope/detach checks; canvas
anchors; popup reading shutdown; Notes capture protections; dictionary data;
disabled-AI checks; writing algorithms; assistant transport privacy checks;
runtime JavaScript syntax and whitespace checks.

The full broad toolbar/OS-mouse regression suite was not rerun.

## Manual testing

1. Export important Notes. Fully extract the 1.2.23 ZIP. Replace the files in
   the existing unpacked extension folder, reload that Chrome entry, and refresh
   test pages. Do not uninstall the existing entry.
2. On Wikipedia, select a sentence and activate Read Aloud. It should read only
   that text. Click Stop, then Play: the old selected-only passage must not remain
   the sole source.
3. Select/read another sentence. Click elsewhere in the article or place a new
   cursor: selected speech should stop. Press Play or activate Read Aloud:
   use the new cursor, or normal default if no meaningful cursor exists.
4. Place a text cursor in the title or a body paragraph. Activate Read Aloud.
   It should continue through following article paragraphs, not stop after the
   title/first section. Hidden text/navigation/sidebar text should stay excluded.
5. Close/reopen during normal cursor reading without clicking the article.
   Verify resumed position. Move the cursor or select a new sentence and
   reactivate: that fresh source should win, with no overlapping speech.
6. Apply/remove each persistent highlight color, including after Stop. Check
   Vocabulary, a Notes draft and Voice to Text in a disposable field.
7. Repeat relevant selection/caret tests in a disposable Google Doc. Docs reading
   remains limited to text/geometry actually exposed by its current rendering;
   unseen/unmapped document pages are not guessed.

## Remaining limitations

- No live Google Docs session, physical microphone or audible voice validation
  was performed in this repair.
- Native word timing varies by voice; fallback resume is phrase-based.
- Default/selected/input/Docs capture limits are unchanged; only DOM article
  cursor continuation bypasses the old short capture limit.
- Docs cannot read unexposed offscreen canvas content or invent word geometry.
- Page reload/navigation resets the current-page reading bookmark.
