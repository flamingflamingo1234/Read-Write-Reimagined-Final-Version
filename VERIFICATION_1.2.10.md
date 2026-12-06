# Read&Write 1.2.10 — no manual Google Docs setup

## What changed

- Clicking Voice to Text in an editable Google Doc automatically readies that tab and starts dictation. Start/Resume does the same.
- There is no Connect button in the tool, no setup tab, and no per-document enable/confirmation step.
- Installation and page load do not start the microphone. Synthetic website-generated clicks cannot start Docs dictation; a trusted user activation is required.
- View-only checks, current-tab/document authorization, native cursor insertion, detachment after each phrase, existing controls, and AI-off behavior remain.
- Only the separately approved Docs-ready download declares debugger permission and the document-start Docs observer. The standard source build's permissions were not broadened.

## Verified

- Unit checks covered automatic start, missing debugger permission, inactive tabs, view-only refusal, document changes, native-only commands, and detachment after failure.
- On the actual shared Google Doc, a fresh session had no manual connection. A synthetic activation did not start recognition. One trusted Voice to Text click automatically readied the Doc and started the controlled recognition instance.
- No connection/setup tab opened, no Connect button remained, and stopping worked. Google's saved document text matched exactly before/after: no new verification sentence was added.
- The Docs-origin fixture used automatic readiness, inserted native trusted input at the iframe cursor, and detached afterward.
- The complete extension regression suite passed, including Notes persistence/recovery, ordinary-page dictation, vocabulary, back navigation, and native toolbar positioning.
- Version 1.2.9 separately verified insertion into the actual editable Doc and cloud persistence using a controlled dictation result. That test sentence was subsequently removed at the user's request.

## Limits and unavoidable permissions

Recognition and speech callbacks are controlled in automation. Physical microphone transcription and audible playback remain unverified. Browser automation uses test-only tab/site access; every workflow with only shipped permissions is not established by this pass. View-only detection in other Google Docs UI languages remains unverified.

Chrome still requires extension installation approval and microphone permission where applicable. Downloading a ZIP does not silently install an extension. Google Docs editing rights cannot be bypassed. A Chrome debugger attachment banner may appear during native insertion.

The Docs-ready download includes the already approved, broad required debugger permission; code-level document scoping is not a browser-enforced site restriction. AI remains off and needs no setup.

## Updating

Back up important Notes before changing installation folders. Replace files in the existing unpacked extension folder to retain its identity, reload at `chrome://extensions`, and refresh the Doc once to load the updated scripts. After that, use the tools normally—no Connect or feature-enable step.
