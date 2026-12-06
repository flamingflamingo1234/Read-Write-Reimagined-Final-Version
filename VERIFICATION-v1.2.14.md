# Highlight and selection-search update

## Changes
- Replaced the extra Add to Notes primary button with Highlight. Typing Notes, saved notes and drafts remain intact.
- Highlight offers pink, yellow, blue and green. Webpage highlights and quotes save locally, with matching webpage text restored on reload.
- Docs selected text can receive live-positioned color overlays. Quotes save locally, but Docs overlays reset on reload and do not edit the Google document.
- Vocabulary shows the selected word and has an explicit Search button. Captured selection survives focus changes; selecting a new word updates an already-open Vocabulary workspace.
- Added native Docs-page selection, modern selection-tile and same-origin typing-frame selection handling.
- Launcher and chooser now remain above open workspaces so visible controls are not covered by the workspace.
- AI remains off. Existing speech behavior and install permissions are unchanged.

## Checks
- Existing unit checks passed for local writing tools, dictionary providers, AI-off safeguards, AI transport, Docs typing permissions, canvas anchor movement, Notes capture and Read Aloud.
- Added regression checks passed for cached vocabulary selection, native Docs-page selection, modern Docs selection selectors and iframe selection.
- Focused Chromium integration passed with browser pointer events: select a word, open Vocabulary, Search without typing; change selection with Vocabulary already open; choose each highlight color; retain an unsaved Notes draft; save and restore webpage highlights after reload.
- Docs-origin rendering fixture passed: modern selection tiles populate Vocabulary, Search works without typing, green highlight overlays appear, and detached text hides its overlay.
- Screenshots of Vocabulary and Highlight were captured and inspected.
- Dictionary responses in the focused browser checks are controlled test responses. These checks do not establish live provider availability.
- The broader lifecycle browser suite stopped at the pre-existing launcher-drag save timeout before reaching its feature checks. It is not reported as fully passing.
- No actual Google Docs cloud session, physical microphone or audible speech session was tested in this release. The Docs fixture is adapter evidence, not proof across every live Docs renderer.

## Reproduce focused checks
`pnpm test:extension:selection`

## Update
Extract the matching ZIP into the existing unpacked extension location, reload that existing extension entry at chrome://extensions, and refresh open webpages and Docs. Do not uninstall the existing extension or replace it with a second copy.
