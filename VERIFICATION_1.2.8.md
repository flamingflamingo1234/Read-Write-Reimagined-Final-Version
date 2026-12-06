# Verification — Read&Write 1.2.8

## Checked

- Extension regression checks passed for ordinary-page reading, Notes save/recovery, dictation cursor handling, vocabulary results, toolbar navigation, dragging, and zoom/pan placement.
- A real public Wikipedia article was opened in desktop Chromium. Native toolbar mouse clicks preserved the highlighted word and initiated lookup without typing it into the search field.
- On that real Wikipedia DOM, spoken-word overlays advanced with utterance start/end callbacks and did not depend on word-boundary events. Speech audio and dictionary responses were controlled; this was not an audible-voice or live-provider acceptance test.
- In a clearly labeled Docs-origin canvas fixture, the adapter read drawn text without reading menus or document metadata.
- In a clearly labeled Docs-origin editor fixture, the native typing path inserted text at the iframe caret, generated a trusted browser input event, left the transcript untouched, and detached afterward.
- Permission, per-document session authorization, origin/frame scope, inactive-tab refusal, and detach-on-error tests passed. AI remains disabled.
- Content-script readiness now compares the installed manifest version, so an older toolbar left in an open tab prompts for a webpage reload instead of being silently reused as the new release.
- The live Wiktionary contract check passed 11 of 12 language cases. The Arabic sample (`كتاب`) exposed an empty definition in an upstream entry and was flagged as a coverage failure. No snapshots or provider responses were silently changed to hide that finding; this release does not claim every live-language contract passed.

## Not yet verified

The user-provided disposable Google Doc still opened Google's sign-in page in the clean test browser, including after link editing was reported enabled. No edit was made to that real Doc. Actual Google Docs canvas compatibility, model insertion, and cloud persistence therefore remain **unverified**. The Docs build is an integration test build, not a confirmed fix for that real document.

Physical microphone transcription and audible playback were not verified in this environment.

## Build distinction and installation

- **STANDARD AI-OFF**: retains the standard permissions; does not automatically capture Google Docs canvas drawing and cannot perform privileged Docs typing.
- **DOCS TEST AI-OFF**: separately approved build with required Chrome debugger permission and a document-start canvas observer limited to `docs.google.com/document/*`. Chrome does not allow debugger permission to be optional. This is a broad browser permission even though extension code limits its use to explicitly connected Docs tabs and detaches after insertion.

Use only one build at a time. Back up/export important Notes before changing installation paths; Chrome identifies unpacked extensions by their folder path. To retain existing settings, replace files in the same unpacked folder, click Reload at `chrome://extensions`, and refresh the Google Docs tab so the document-start observer can run.

For the Docs test build, open Voice to Text → Connect Google Docs typing, review the connection explanation, connect the tab, return to the document, place its cursor, and start dictation. Do not test on irreplaceable text. A connection lasts only for this browser session and document tab.
