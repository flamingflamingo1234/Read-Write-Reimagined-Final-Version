# Highlighting and selection-first reading

## Behavior
- Read Aloud uses an explicitly selected passage, retaining DOM word ranges and live Docs selection anchors.
- With no selected passage, a remembered text cursor starts DOM reading at that position. Text-field cursors read the remaining value; text-field selections read the selected value.
- Docs can start at a uniquely identified visible caret. Multiple collaborator carets are not guessed between.
- Default reading stays limited to visible rendered text. Explicit DOM selections/caret ranges can include subsequent offscreen text, excluding hidden and unrelated elements.
- Recoloring removes the previous color's registered ranges.
- Once DOM selection reading starts, the source snapshot is retained but native selection paint is cleared so it cannot conceal the yellow context and blue spoken-word colors.
- Highlight saves invalidate pending restoration work and reapply the confirmed saved range, preventing older storage snapshots from erasing new highlights.
- Microphone-on-close behavior and Final Version download naming remain unchanged.

## Evidence
- Focused Chromium checks passed for four highlight colors, toggling, recoloring, duplicate cleanup, reload restoration, Notes draft preservation and Vocabulary selection lookup.
- Controlled speech callbacks in Chromium verified exact selected-passage reading, cursor-start reading, text-field reading and matching native blue word ranges.
- Read Aloud unit checks cover Docs selection and caret handling, fluent phrase construction, native timing, fallback context and stale callbacks.
- Docs-origin rendering fixtures verified student-highlight placement and scrolling. These are not live Google Docs acceptance tests.
- Dictation shutdown regression checks passed using recognition doubles.
- The user's exact reported highlighting failure was not reproduced; all four colors also passed the baseline fixture checks before these changes.
- No live microphone transcription or audible speech acceptance test was performed.
