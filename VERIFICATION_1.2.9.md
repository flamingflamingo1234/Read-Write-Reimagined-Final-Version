# Read&Write 1.2.9 — Docs verification update

This release adds a view-only guard to the separate Docs test build. AI remains off. The standard build still has no debugger permission or automatic Docs canvas capture.

## Actual document findings

- The shared Google Doc now opens anonymously in Editing mode using the sharing link. The former sign-in and view-only blockers were cleared.
- Read Aloud extracted visible canvas text from the actual Google Doc and produced a visible spoken-word overlay. This was an actual document, not the local canvas fixture.
- Before sharing was corrected, Google Docs explicitly displayed “Request edit access” and “You can only view this document” for the clean browser. The actual view-only protection was tested in that state.
- In Editing mode, a controlled final dictation result was delivered through the extension's Voice to Text UI. The native typing path inserted a unique verification sentence at the document end, and the manual transcript remained empty.
- After a browser reload, a separate read-only check of Google's first-party saved document text confirmed that exact unique sentence was retained at the document end. This verifies an actual document-model update, not merely acknowledgment of a native typing command.
- The new guard checks known visible view-only controls before dictation starts and again before each native insertion. The existing manual transcript is not used as a fallback for Docs dictation.
- Actual-Doc visible reading and the word overlay passed. While the Doc was view-only, Voice to Text displayed the access explanation without starting recognition, attaching the debugger, or adding text to the transcript.
- The initial combined editing check failed because it looked for the saved sentence in Read Aloud's current visible-text output. A saved sentence need not occur in that output. The corrected, read-only cloud-persistence check passed without inserting a second sentence. Production reading still uses visible text only; whole-document export is a test-only verification step for the explicitly authorized disposable Doc.

## Regression results

The complete extension regression suite passed on its sequential retry, including Notes migration/recovery, ordinary-page dictation, vocabulary, back navigation, and native toolbar positioning. Its initial run, concurrent with the live Docs check, failed while opening a second-page Notes workspace; the retry passed without changing Notes code. That initial failure is recorded rather than treated as a clean first-pass result.

## Limits

Editable-document insertion and cloud persistence were verified for this actual Doc and browser test configuration using a controlled transcript. This does not establish physical microphone transcription, every Docs layout, or every browser configuration. The view-only detector is based on known English Docs controls; other UI languages are not verified.

Speech callbacks are controlled for these checks. Physical microphone transcription and audible playback remain unverified. Word-by-word speech keeps highlighting independent of browser word-boundary events but may sound less fluid.

The browser automation copy uses test-only tab and site access to control and inspect the test pages. This pass is not a verification of every workflow using only the shipped permission set.

The earlier live Wikipedia selection/word-overlay checks remain valid; this change is limited to Docs dictation access handling. The live dictionary check previously passed 11/12 language cases, flagging an empty Arabic upstream definition; that unrelated coverage issue was not hidden or changed.

## Install

Use only one build. The **DOCS TEST** build requires broad Chrome debugger permission, as separately approved, plus its Docs-only document-start observer. It is not an optional Chrome permission. The standard build cannot perform privileged Docs typing.

Back up important Notes before changing unpacked installation paths. To preserve the extension identity, replace files in the existing unpacked folder, reload at `chrome://extensions`, and refresh the Doc tab. For editable Docs, use Voice to Text → Connect Google Docs typing. No dictation should start in a detected view-only document.
