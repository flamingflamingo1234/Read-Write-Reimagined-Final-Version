# Vocabulary access and highlight stability

## Changes
- Vocabulary automatically searches a newly selected word while visible, after a short debounce. Manual typing, Enter and Search remain available at the top.
- Language and detailed provider information are expandable. Automatic results do not steal focus or scroll the page to the definition.
- Same color on the same selection toggles its highlight off. A different color changes the saved highlight instead of adding another overlapping record.
- Older duplicate highlights on the exact same selection are collapsed when toggling or changing its color.
- Docs overlay redraws are coalesced into animation frames. Canvas anchors are resolved from a single fresh snapshot per redraw rather than one canvas scan per word.
- Overlay elements are reused, and Docs highlights are limited to 1,000 words per tab with an explicit error for larger selections.
- Docs accessibility-label anchors verify their document position, preventing recycled screen-fixed labels from carrying highlights to unrelated text.
- Docs overlays remain extension-only and reset on reload; quotes remain locally saved. AI stays off.

## Verification
- JavaScript syntax and diff checks passed.
- Dictionary and Read Aloud regression checks passed.
- Focused Chromium checks passed for automatic selection search, visible Search controls, manual Search, all four color toggles, duplicate-free storage, Notes draft preservation and webpage highlight restoration after reload.
- Docs-origin fixture checks passed for toggling, moving with the document on scroll, hiding offscreen, restoring verified positions on scroll-back, batching a burst of 200 scroll events, and detached-anchor cleanup.
- Vocabulary and Highlight screenshots were inspected.
- Dictionary responses were controlled in browser checks. Docs checks used an explicit rendering fixture, not a live cloud document.
- The user's actual page crash was not reproduced. These changes remove unbounded/duplicated highlight work; they do not establish that every possible crash cause is eliminated.

## Update
Save any open Notes draft. Replace the existing unpacked extension folder with this release, reload the existing entry at chrome://extensions, and refresh open webpages and Google Docs.
