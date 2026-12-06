# Reading highlight update

## Change
- Regular webpages: yellow current-paragraph text and dark-blue current-word text with white lettering.
- Google Docs: yellow visible paragraph/text-block context and a translucent dark-blue current-word marker so canvas text remains visible.
- Only real voice word-boundary events move the blue marker. Voices without these events retain yellow context, without guessed word timing.
- Existing speech rate, playback controls, selection lookup, Notes and permissions remain unchanged.

## Verification
- Extension unit checks passed for writing tools, dictionary, AI-off guards, transport, Docs typing, Docs canvas anchors, Notes capture and Read Aloud.
- Chromium reached and passed the new native-highlight assertions: paragraph text across inline markup, dark-blue/white styling, word timing and highlight priority. Captured screenshot confirmed the yellow paragraph and blue word.
- Preserved the existing DOM word-marker fallback after the browser check identified its removal.
- Read Aloud regression checks passed again after restoring that fallback, including paragraph transitions.
- The broader Chromium suite could not complete on its next attempt: an unrelated launcher-drag position check timed out before the reading tests.
- No new audible speech, physical microphone or actual Google Docs session was tested for this color-only release. Docs canvas movement/offscreen checks use the existing automated adapter tests.

## Update
Use the matching Docs-ready ZIP, replace the existing unpacked extension folder, reload it at chrome://extensions, then refresh open webpages and Google Docs.
