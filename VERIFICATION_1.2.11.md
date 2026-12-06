# Read&Write 1.2.11 — fluent reading and selected-word vocabulary

## Changes

- Read Aloud speaks bounded natural phrases, not one separate utterance per word. Short chunks reduce exposure to long-utterance browser stalls.
- Native word-boundary events drive highlighting. When unavailable, estimated timing advances only the visual highlight, never the speech position. Estimated highlighting freezes during Pause and stops after cancellation.
- Duplicate or stale completion/error callbacks cannot replay, skip, or advance another phrase. Browser interruptions produce a visible stopped/error message instead of silently leaving the controls marked Reading.
- Duplicate Docs rendering at the same text position is ignored; genuine repeated words at distinct positions are retained.
- Vocabulary checks the selected word when Look up word is clicked, including while its panel is already open and after previously entering a different word. An unchanged old selection does not override deliberate typing.
- Docs reading and vocabulary share visible word geometry from available accessibility labels or observed canvas text. Font measurements locate words in accessibility labels; selection mapping uses leaf selection rectangles, not a page-sized SVG container. Unicode ligatures and invisible caret markers no longer obstruct word lookup.
- Existing pastel styling, Notes, dictation controls, automatic Docs readiness, permission scope, and AI-off configuration are preserved. No new setup toggle or clipboard permission was added.

## Verification

- The extension regression suite passed: dictionary/base-form behavior, AI-off/privacy checks, Docs typing guards, Notes persistence/recovery, ordinary dictation, workspace navigation, speech controls, and native toolbar positioning.
- Deterministic speech tests covered phrase-length speech, complete text ordering, legitimate repeated words, duplicate completion events, stale callbacks, native boundary highlighting, estimated highlighting without boundaries, Pause/Resume/Stop, interruptions, paused-engine restart, and Docs rendering deduplication.
- Geometry tests covered existing Docs accessibility text when canvas capture is empty, variable-width fonts, invisible iframe markers, and full-page SVG containers.
- On the actual shared Google Doc, native mouse selection of two different words triggered lookups without entering text. The second lookup worked with Vocabulary already open. First-party saved document text was identical before/after; no verification sentence was inserted.
- On live public Wikipedia, a real toolbar mouse click preserved the selected word and triggered lookup. Controlled native word-boundary events moved highlighting within a single phrase without creating a separate speech request per word.

## Limits

Speech synthesis/recognition events and dictionary responses were controlled in browser checks. These establish behavior and routing, not actual audible fluency, perfect audio/highlight synchronization, microphone quality, or current upstream dictionary availability. Highlighting without reliable voice timing is approximate. Browser voice/device failures can still interrupt playback; they are surfaced rather than silently replayed.

Browser automation uses test-only tab/site access; this is not proof that every workflow has been exercised with only shipped permissions. The Docs-ready build retains the previously approved broad required debugger permission and document-start observer. The standard build still does not declare those capabilities.

## Updating

Use one installed copy. Preserve Notes by replacing files in the existing unpacked extension folder, reload in `chrome://extensions`, and refresh open pages/Docs once. No separate Docs connection or feature-enable step is needed. Chrome installation/microphone approval and document editing rights still apply.
