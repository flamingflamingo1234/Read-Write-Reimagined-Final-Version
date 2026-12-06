# Five-tool workspace implementation and testing report

> Current release 1.2.2: AI is preserved for development but hidden/disabled in the shared/cohort build. Read `AI_TESTING_CONFIGURATION.md` for current adult-only test restrictions and exact configuration. The earlier five-tool implementation history below is not live-AI approval.

## Version 1.2.1 update

- Removed the More Tools category and heading without replacing the category.
  Its working tools remain under Studying.
- Added a consistent labeled Back control to every primary workspace and kept
  labeled Back controls on secondary floating-tool screens. Back opens the main
  toolbar without hiding the extension, stopping speech, or discarding Notes.
  Minimize and Close remain separate.
- Preserved all four AI actions with their full labels. Missing pairing and
  unapproved backend safety setup explain temporary unavailability.
- Investigated the existing OpenAI backend without student-text generation.
  Credential/model metadata and live development health checks succeeded.
  Backend safety approval remains off pending operator verification.
- Extension regression tests, all primary/secondary Back checks, backend tests,
  shared declaration build, and API typecheck passed. See
  `AI_CONNECTION_REVIEW.md` for details and unresolved AI readiness requirements.

The original implementation notes below are historical.

## Backup

A verified ZIP of the extension and dependency manifests was created before feature edits. It is supplied separately as **Backup — before the five-tool toolbar update**.

The backup contains project files, not the Chrome profile or its saved browser data. Updating an existing unpacked extension in the same installation folder and reloading it does not require uninstalling it. Keep the backup separately from the updated build.

## Implemented

| Tool | On-page behavior | Status and limits |
| --- | --- | --- |
| Read Aloud | Starts selected/article text immediately; persistent play/pause/resume/stop/restart, speed and voice controls; no interruption when the chooser closes | Implemented; voice/audio availability depends on Chrome and the device |
| Voice to Text | Starts browser recognition on selection, shows listening state, retains an eligible page text-field cursor, supports contenteditable best effort, provides editable transcript fallback, pause/resume/stop/restart | Implemented; requires browser support, microphone permission, and possibly the browser vendor's speech service |
| Typing Notes | Opens beside the page, preserves drafts through feature switches, saves to Chrome storage, copies notes, restores saved content after reload | Implemented; Save is required for between-session persistence; currently one shared local notebook |
| Vocabulary Search | Prefills selected word, offers supported dictionary languages and pronunciation/definitions/examples where supplied, per-request consent, Save Word, source citation, helpful provider failures | Implemented; provider availability and coverage vary; no request merely from opening the panel |
| AI Assistant | Opens with selected or entered text, preserves the original selected passage, offers Explain/Simplify/Summarize/Vocabulary controls | Backend not connected; actions clearly report unavailable and send no text |

The chooser closes automatically after primary selection. A separate workspace remains usable. The minus control minimizes without stopping active speech; the close control deactivates that workspace. A compact independent dock restores minimized workspaces and stops active reading/microphone sessions. Closing or reopening the chooser does not stop active features. Notes are preserved through switches.

Existing secondary tools remain under the category list: local writing utilities, highlighters, collected highlights, Saved Words, Screen Masking, settings, and help. Primary Read Aloud, Voice to Text, and Vocabulary controls are retired from the visible dashboard; the dashboard now explains where to find them. The extension remains Manifest V3, with the same `activeTab`, `scripting`, `storage`, and two existing dictionary-provider host permissions.

## Verification completed

- JavaScript syntax checks passed for injected scripts, dashboard scripts, and popup scripts.
- Manifest, injected-module paths, dashboard asset references, unique IDs, and unchanged permission checks passed.
- `pnpm test:extension` passed on the final code.
- Local writing-rule and dictionary-provider data checks passed.
- Actual unpacked-extension Chromium lifecycle checks passed for injection, show/hide, category navigation, keyboard focus, deactivation, small viewport reachability, movement/saved position, and highlight restoration.
- Five-tool Chromium workspace checks passed for immediate activation, automatic chooser closing, independent reopen/minimize behavior, reading pause/resume and speed, Notes save/copy/reload persistence, switching all five features without losing Notes, and a narrow-screen dock that does not cover the Notes workspace.
- Dictation UI/state tests covered retained textarea-cursor insertion, transcript fallback, password-field exclusion, pause/resume/stop/restart, and permission-denied feedback.
- Dictionary UI tests covered per-request consent, definition/pronunciation rendering, stale-response rejection after editing a word, and vocabulary saving through the actual worker and Chrome storage.
- AI actions reported unavailable without sending text; editing the input preserved the original selected passage.
- A browser tester independently inspected the real unpacked extension and captured rendered chooser and Notes screenshots.

## Important test boundaries

Successful speech/transcription and dictionary response integration scenarios use explicit service fixtures in the test profile. These prove the extension's controls, state transitions, cursor insertion, request handling, and real Chrome storage—not audible playback, physical microphone accuracy, or live dictionary-provider availability. No simulated results are included in the shipped UI.

On 2026-11-13, a separate native Chromium diagnostic confirmed a live English
`library` lookup through the extension, including definition rendering and source
attribution. That session had no browser-visible microphone, no synthesis voices,
and only a null audio output. Native recognition reported a permission error and
native Read Aloud failed. Real allow/deny prompts, successful microphone
transcription, physical capture shutdown after Stop, and audible output remain
unverified in that hosted session. The user subsequently reported that Voice to
Text and Read Aloud both work locally after receiving the version 1.2.0 download.
That confirms basic use as observed by the user, not the individual permission,
insertion, playback-control, or microphone-shutdown checks.
See `LIVE_SPEECH_VERIFICATION.md` for exact observations and boundaries.
Third-party sites with highly customized editors or closed shadow roots may not
accept insertion; the editable transcript remains the fallback. The earlier
AI/Notes implementation summary above is historical; this verification did not
reassess those features.

Use `FLOATING_TOOLS_TESTING.md` for the full manual test procedure.
