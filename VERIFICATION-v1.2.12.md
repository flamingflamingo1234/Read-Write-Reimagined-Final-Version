# Read&Write 1.2.12 — AI off, Docs-ready

## Changes

- Displayed 1× maps once to native speech rate 0.6; saved multipliers remain multipliers.
- Speech remains phrase-based. Moving word markers use real voice word-boundary events,
  not competing estimated timers. Without word timing, the current phrase is highlighted.
- Docs highlights use live positions. Canvas redraws must match editor identity, document
  position and complete rendered context; a repeated word elsewhere is not a valid match.
  Unverifiable or offscreen markers disappear instead of jumping to unrelated words.
- Docs-ready selection capture loads before opening the toolbar. Vocabulary snapshots
  selected words before toolbar focus/async preferences; manual typing remains optional.
- Add to Notes appends selected text to the current notebook, keeps the unsaved draft,
  and saves an immutable version. Failed saves retain the draft with a visible message.
  Edits made during saving are kept and explicitly still need Save.
- Google Docs capture uses visible rendered selections only. Keep the selected words
  onscreen; this is not whole-document or offscreen extraction.
- Existing pastel styles and other tools remain; AI stays disabled.

## Verification performed

- General extension suite passed, including the real Chromium toolbar, dictation fixtures,
  vocabulary, notebook migration, concurrent versions, storage failure, export, reload,
  keyboard navigation, native small-window checks, and disabled-AI guards.
- Native Add to Notes UI checks passed: current named notebook, full selected passage,
  preservation of an unsaved draft, failed save, retry without duplicate capture,
  empty-selection rejection, and saved-text persistence after reload.
- Focused current-code canvas tests passed: live scrolling, offscreen repeated words,
  changed line context, redraw, replacement canvases, detached canvases.
- Focused reading tests passed: 1× → 0.6, fluent phrase requests, real boundary priority,
  stable phrase fallback, live anchor movement, pause/stop, stale callbacks, interruption.
- Focused Notes capture tests cover successful save, edits made while saving, and failure.
- Real anonymously editable disposable Google Doc: extension preloaded before opening;
  speech text and live markers available; scroll updates/hides the current marker without
  another boundary; native mouse drag → Vocabulary without typing; a different selection
  → lookup with Vocabulary already open; native drag → Add to Notes preserves an unsaved
  note and saves the selected word. First-party saved Doc text was identical before/after.
- Real public Wikipedia: selected-word lookup and boundary-driven highlighting passed.
- Speech and dictionary responses were controlled in those browser runs. The real Doc
  assertions all passed; its process wrapper subsequently reported an ESRCH cleanup error.
  The separate Wikipedia run completed successfully.

## Limits

This environment did not verify audible playback, real microphone transcription, or
every installed Chrome voice. Exact moving word highlights require voice word timing
and verifiable positions; other voices get phrase highlighting. The broader Docs/browser
zoom matrix is not claimed complete. The disposable real Doc was not edited in this run;
native typing fixtures are not new proof of cloud-saved real-Doc dictation.

## Package and update

The standard source manifest does not gain debugger permission. The separately approved
Docs-ready ZIP includes debugger, Docs site access, and Docs-only early capture.
No Connect or feature-enable step is needed. Normal Chrome installation/microphone
approval and Google Docs editing rights still apply.

Save/export any open notes first. Replace files in the **same existing unpacked folder**,
click that extension entry's Reload at chrome://extensions, then refresh open Docs once.
Do not remove/re-add the extension, change its folder, or run an older duplicate:
saved extension notes belong to its existing identity. Older ZIPs remain backups.

The packaging script checks ZIP integrity, AI-off configuration, and byte-for-byte
matching runtime JavaScript. Tests and browser-profile data are excluded from the ZIP.
