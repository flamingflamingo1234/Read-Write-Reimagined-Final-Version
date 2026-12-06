# Phase 2 audit and implementation status

> Current five-tool on-page experience and verification: see `FLOATING_TOOLS_STATUS.md`. The audit below documents the earlier Phase 2 stages.

## Audit findings

- The project already had a Manifest V3 popup, floating launcher, category menu, dashboard, local Chrome storage, saved vocabulary, reading/study notes, and local text utilities.
- The launcher and dashboard were real interactions, but some labels overstated readiness. Tools without implementations were disabled; AI explanations had no configured backend.
- Read Aloud previously only started or stopped speech, with a speed preference but no voice selection, pause/resume, or restart controls.
- Simplify Text only substituted a small word list. Key Sentences ranked by repeated words and did not explain the method or support sentence-level copying/highlighting.
- Speech Input, Word Prediction, Check It, Dictionary, Picture Dictionary, Screen Masking, Screenshot Reader, Highlighters, and Collect Highlights were not implemented.
- The extension has no external service configured for AI or OCR. Dictionary lookup uses one explicitly allowlisted HTTPS provider; page access remains scoped to `activeTab`.

## Implemented in this stage

- [x] Keep the existing MV3 extension, popup, floating launcher, dashboard, and local storage.
- [x] Read Aloud controls: play, pause, resume, restart, stop, speed, and browser voice selection.
- [x] Show speech sentence progress when browser speech-boundary events are available. The extension does not rewrite page DOM to highlight text.
- [x] Show original and locally simplified text, with copy support, limited vocabulary/phrase rules, and cautious semicolon clause splitting.
- [x] Estimate key sentences using passage word-frequency and position, with reasons, copy actions, and a highlighted dashboard preview.
- [x] Talk & Type with browser speech recognition, cursor insertion, pause/resume/stop, permission errors, and no extension-side audio storage.
- [x] Word Prediction using a small local phrase map and word list, cursor-aware insertion, keyboard shortcuts, and an on/off control.
- [x] Check It with a limited set of local rules, highlighted issue preview, explanations, and apply/dismiss actions. Native browser spellcheck remains separately available.
- [x] Screen Masking with vertical position, height, color, and transparency controls. The overlay does not intercept page interactions.
- [x] Highlighters and Collect Highlights using the browser Custom Highlight API when available; highlights save locally with source/date, and can be copied, recolored, exported, or removed.
- [x] Saved Words search, personal notes, collections, remove, and CSV export.
- [x] Dictionary lookup in English through Free Dictionary API and in additional languages through Wiktionary's experimental structured definition endpoint, with source attribution and disclosure that only the requested word (plus normal network metadata) is sent. Picture Dictionary remains unconnected.
- [x] Dashboard font, text size, line/letter/word spacing, high-contrast preferences, and quick help/tutorial notes.
- [x] Use Beta and Coming Soon labels to avoid claiming unverified or unimplemented features are complete.
- [x] Keep AI, OCR, and other unconfigured external-service dependencies unconfigured rather than simulating results.

## Later implementation steps

- [ ] Reading tools: Picture Dictionary and a real OCR implementation for Screenshot Reader.
- [x] Restore saved highlights across adjacent text nodes and common paragraph boundaries without rewriting page markup; missing or changed quotes are skipped safely.
- [ ] Dashboard/accessibility: verify that every setting scales all relevant UI text and test screen-reader behavior.
- [ ] Full Chrome quality assurance on articles, long pages, image-heavy pages, form fields, restricted pages, different viewport sizes, and keyboard navigation.

## Verification status

- Automated local text-rule tests: `node read-write-extension/tests/writing-tools.test.js` passes; JavaScript syntax checks pass.
- The automated lifecycle test loads an isolated unpacked extension in headless Chromium. Hands-on Chrome testing is still needed for visual behavior and broader page coverage; newer browser-dependent features remain labeled Beta.
- Speech-recognition support and audio processing depend on the browser. No extension server stores or processes audio.
- Highlight restoration remains limited to the same URL and supported text nodes; whitespace is collapsed for matching, duplicate quotes use the first match, and unusual page layouts or later edits may prevent a match.
