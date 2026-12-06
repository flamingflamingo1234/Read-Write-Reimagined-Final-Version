(() => {
  if (window.__readWriteReimaginedLoaded) return;
  window.__readWriteReimaginedLoaded = true;
  window.__readWriteReimaginedVersion = chrome.runtime.getManifest().version;
  const aiEnabled = globalThis.ReadWriteFeatures?.aiAssistantEnabled === true;
  const secondaryCategoriesVisible = globalThis.ReadWriteFeatures?.secondaryCategoriesVisible === true;

  const categories = [
    {
      id: "reading",
      icon: "R",
      label: "Reading",
      description: "Listen and work through passages.",
      tools: [
        { id: "picture-dictionary", icon: "P", label: "Picture Dictionary", description: "Explore word meanings with pictures.", state: "Coming Soon", ready: false },
        { id: "screen-masking", icon: "M", label: "Screen Masking", description: "Dim the page outside a movable reading band.", state: "Beta" },
        { id: "screenshot-reader", icon: "O", label: "Screenshot Reader", description: "OCR is not connected yet.", state: "Coming Soon", ready: false },
        { id: "explain-ai", icon: "E", label: "Explain a Passage", description: "A secure AI connection is not configured.", state: "Coming Soon", ready: false },
      ],
    },
    {
      id: "writing",
      icon: "W",
      label: "Writing",
      description: "Work through words and ideas.",
      tools: [
        { id: "simplify", icon: "S", label: "Simplify Text", description: "Compare your text with limited local wording changes.", state: "Beta" },
        { id: "key-sentences", icon: "K", label: "Key Sentences", description: "See sentences ranked by a local passage estimate.", state: "Beta" },
        { id: "word-prediction", icon: "W", label: "Word Prediction", description: "Get limited local suggestions while writing.", state: "Beta" },
        { id: "check-it", icon: "C", label: "Check It", description: "Review a limited set of local writing suggestions.", state: "Beta" },
      ],
    },
    {
      id: "studying",
      icon: "S",
      label: "Studying",
      description: "Keep vocabulary and practice in your own words.",
      tools: [
        { id: "vocabulary", icon: "V", label: "Vocabulary List", description: "Save the selected word or phrase.", state: "Beta" },
        { id: "highlighters", icon: "H", label: "Highlighters", description: "Mark selected text without changing webpage markup.", state: "Beta" },
        { id: "collect-highlights", icon: "C", label: "Collect Highlights", description: "Save selected text and its source in your study list.", state: "Beta" },
        { id: "explain-vocabulary", icon: "E", label: "Explain Vocabulary", description: "A secure AI connection is not configured.", state: "Coming Soon", ready: false },
        { id: "saved-words", icon: "V", label: "Saved Words", description: "Review or remove saved vocabulary.", state: "Beta" },
        { id: "highlights-library", icon: "C", label: "Collected Highlights", description: "Review, copy, and export saved highlights.", state: "Beta" },
        { id: "dashboard", icon: "D", label: "Student Dashboard", description: "Open your full reading and study space.", state: "Beta" },
        { id: "settings", icon: "S", label: "Settings", description: "Adjust reading preferences.", state: "Beta" },
        { id: "help", icon: "?", label: "Help & Tutorials", description: "Learn how to use the current tools.", state: "Beta" },
      ],
    },
  ];

  // Retain legacy definitions for development, but never surface duplicate AI tools.
  for (const category of categories) {
    category.tools = category.tools.filter(tool => !["explain-ai", "explain-vocabulary"].includes(tool.id));
  }
  const availableTools = new Map(categories.flatMap((category) => category.tools).map((tool) => [tool.id, tool]));
  let launcherHost;
  let shadow;
  let panelMode = "closed";
  let selectedCategory = "reading";
  let listSearch = { text: "", time: 0, choice: null };
  let activeTool = null;
  let activeResult = "";
  let activeOriginal = "";
  let lastSpokenText = "";
  let maskActive = false;
  let maskSettings = { position: 0.48, height: 64, shade: "charcoal", opacity: 0.34 };
  let selectedRange = null;
  let selectedHighlightColor = "yellow";
  const appliedHighlightRanges = new Map();
  const docsHighlights = new Map();
  let lastDocsSelectedWords = [];
  let readingCaretRange = null;
  let readingInput = null;
  let docsReadingCaret = null;
  // Only page interaction may replace the source snapshot. Toolbar focus and
  // clearing native selection paint must not turn it into a different cursor.
  let selectionSnapshotLocked = false;
  let launcherPosition = null;
  let preferredLauncherPosition = null;
  let lastSelection = "";
  let suppressNextClick = false;
  let dragStart = null;
  let floatingTools = null;
  let highlightRestoreVersion = 0;
  let highlightRestoreTimer = null;
  let pageContentObserver = null;
  let readingPlan = { text: "", words: [] };
  let readingBookmark = null;
  let readingSelectionSuppressed = false;
  let readingIntent = 0;
  let highlightClickBusy = false;
  let speechGeneration = 0;
  let selectionRevision = 0;
  const selectionAtPointerDown = new WeakMap();
  let refreshSpeechHighlight = null;
  let speechHighlightFrame = null;
  let readyResolve;
  const ready = new Promise((resolve) => { readyResolve = resolve; });

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);

  function currentTool() {
    return availableTools.get(activeTool) || null;
  }

  function getPageText() {
    const source = document.querySelector("article, main, [role='main']") || document.body;
    if (!source) return "";
    const readable = source.cloneNode(true);
    readable.querySelectorAll(
      "nav, aside, footer, header, script, style, noscript, [aria-hidden='true'], [role='navigation'], [role='advertisement'], .advertisement, .ad-container",
    ).forEach((node) => node.remove());
    return readable.innerText?.trim().slice(0, 12000) || "";
  }

  function getSelectedOrPageText() {
    return window.getSelection()?.toString().trim() || lastSelection || getPageText();
  }

  function isGoogleDocumentEditor() {
    return (location.hostname === "docs.google.com" && location.pathname.startsWith("/document/"))
      || !!document.querySelector(".kix-appview-editor, .kix-page");
  }

  // Build speech and exact source ranges from rendered viewport text only.
  // Never use document.title, metadata, detached clones, or offscreen text.
  function getArticleReadingText() {
    // Resume only in this unchanged page session, and only while every source
    // anchor still verifies. A fresh page selection/caret always wins.
    const docsSelection = isGoogleDocumentEditor() ? getDocsSelectedText() : "";
    if (isGoogleDocumentEditor() && !docsSelection) discardSelectedReading();
    const saved = readingBookmark;
    const liveSelection = window.getSelection?.();
    const hasLiveSelection = !readingSelectionSuppressed && liveSelection?.anchorNode?.getRootNode() !== shadow
      && liveSelection?.toString().trim();
    if (!hasLiveSelection && saved && saved.intent === readingIntent && saved.url === location.href
      && saved.offset < saved.plan.text.length && saved.plan.words.length
      && saved.plan.words.every(word => word.range
        ? word.range.startContainer.isConnected && word.range.endContainer.isConnected
          && word.range.toString() === saved.plan.text.slice(word.start, word.end)
        : word.getRects?.().length)) {
      const offset = saved.offset;
      readingPlan = {
        ...saved.plan,
        text: saved.plan.text.slice(offset),
        words: saved.plan.words.filter(word => word.start >= offset)
          .map(word => ({ ...word, start: word.start - offset, end: word.end - offset })),
      };
      return readingPlan.text;
    }
    if (isGoogleDocumentEditor()) {
      let response = requestDocsCanvasWords();
      const selected = !readingSelectionSuppressed && !!docsSelection;
      if (selected && lastDocsSelectedWords.map(word => word.text).join(" ").trim() !== docsSelection) {
        // An exposed iframe selection is still a valid speech source even if
        // Docs has not supplied geometry. Never substitute unrelated canvas
        // text, and never invent word markers for an unmapped selection.
        readingPlan = { text: docsSelection.slice(0, 12000), words: [], source: "selection" };
        return readingPlan.text;
      }
      if (selected) {
        response = lastDocsSelectedWords.filter(word => word.getRects?.().length);
      } else if (docsReadingCaret) {
        const caret = docsReadingCaret.isConnected ? docsReadingCaret.getBoundingClientRect() : null;
        const index = !caret?.height ? -1 : response.findIndex(word => word.bottom > caret.top
          && (word.top > caret.bottom - 2 || word.right > caret.left + 1));
        response = index < 0 ? [] : response.slice(index);
      }
      const plan = { text: "", words: [], source: selected ? "selection" : docsReadingCaret ? "cursor" : "page" };
      const seenWords = new Set();
      const paragraphs = [...document.querySelectorAll(".kix-paragraphrenderer")]
        .map(node => ({ node, rect: node.getBoundingClientRect() }));
      for (const item of response.slice(0, 4000)) {
        if (typeof item.text !== "string" || !Number.isFinite(item.left) || !Number.isFinite(item.top)) continue;
        const tokens = [...item.text.matchAll(/\S+/gu)];
        for (const token of tokens) {
          const left = item.left + item.width * token.index / item.text.length;
          const width = item.width * token[0].length / item.text.length;
          const key = `${token[0]}:${Math.round(left * 2)}:${Math.round(item.top * 2)}`;
          if (seenWords.has(key)) continue;
          seenWords.add(key);
          if (plan.text.length + token[0].length + 1 > 12000) break;
          if (plan.text) plan.text += " ";
          const start = plan.text.length;
          plan.text += token[0];
          const paragraph = paragraphs.find(({ rect }) => left >= rect.left - 2
            && left + width <= rect.right + 2 && item.top >= rect.top - 2
            && item.top + item.height <= rect.bottom + 2)?.node;
          plan.words.push({ start, end: plan.text.length, paragraph,
            getRects: typeof item.getRects === "function" ? item.getRects : (() => []),
            rect: { left, top: item.top, width, height: item.height, right: left + width, bottom: item.top + item.height } });
        }
      }
      readingPlan = plan;
      return plan.text;
    }
    if (readingInput?.node.isConnected) {
      const { node, start, end } = readingInput;
      const selecting = end > start && !readingSelectionSuppressed;
      const value = node.value.slice(selecting || end === start ? start : 0, selecting ? end : undefined).trim().slice(0, 12000);
      readingPlan = { text: value, words: [], source: selecting ? "selection" : "cursor" };
      return value;
    }
    const excluded = "head, title, meta, link, nav, aside, footer, script, style, noscript, template, form, button, textarea, input, select, [hidden], [aria-hidden='true'], [role='navigation'], [role='banner'], [role='complementary'], [role='advertisement'], .advertisement, .ad-container, .ads, .sidebar, .related-posts, .related-articles, .social-share, .metadata, .meta-data, .byline, time, [rel='author'], [itemprop='author'], [itemprop='datePublished'], [itemprop='dateModified'], #rw-reimagined-floating-toolbar";
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft || 0;
    const top = viewport?.offsetTop || 0;
    const right = left + (viewport?.width || innerWidth);
    const bottom = top + (viewport?.height || innerHeight);
    const inView = (rect) => rect.width > 0 && rect.height > 0
      && rect.right > left && rect.left < right && rect.bottom > top && rect.top < bottom;
    const eligible = (node) => {
      if (node.closest(excluded)) return false;
      for (let parent = node; parent; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        if (style.display === "none" || style.visibility !== "visible" || Number(style.opacity) === 0) return false;
        if (style.clip === "rect(0px, 0px, 0px, 0px)" || style.clipPath === "inset(50%)") return false;
        if (parent.matches("details:not([open])") && !parent.querySelector("summary")?.contains(node)) return false;
      }
      return true;
    };
    const visibleRange = (range, node) => [...range.getClientRects()].some(rect => {
      if (!inView(rect)) return false;
      let x1 = Math.max(left, rect.left), x2 = Math.min(right, rect.right);
      let y1 = Math.max(top, rect.top), y2 = Math.min(bottom, rect.bottom);
      for (let parent = node.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
        const style = getComputedStyle(parent);
        const bounds = parent.getBoundingClientRect();
        if (/(hidden|clip|auto|scroll)/.test(style.overflowX)) {
          x1 = Math.max(x1, bounds.left); x2 = Math.min(x2, bounds.right);
        }
        if (/(hidden|clip|auto|scroll)/.test(style.overflowY)) {
          y1 = Math.max(y1, bounds.top); y2 = Math.min(y2, bounds.bottom);
        }
      }
      return x2 > x1 && y2 > y1;
    });
    const selected = window.getSelection();
    let requestedRange = readingSelectionSuppressed ? null : selected?.anchorNode?.getRootNode() !== shadow
      && selected?.toString().trim() && selected.rangeCount
      ? selected.getRangeAt(0) : selectedRange;
    let readingSource = requestedRange && !requestedRange.collapsed ? "selection" : "page";
    const caret = readingCaretRange;
    if ((!requestedRange || requestedRange.collapsed) && caret?.startContainer.isConnected) {
      const parent = caret.startContainer.parentElement;
      // A title can live in its own <article> or <main>. Prefer an enclosing
      // article with prose, or the following article body, not that title-only
      // wrapper. The restriction still excludes menus/ads and ends at the body.
      const scopes = [];
      for (let node = parent; node && node !== document.body; node = node.parentElement) {
        if (node.matches('article, main, [role="main"], [role="article"], [itemprop="articleBody"], .mw-parser-output, #mw-content-text')) scopes.push(node);
      }
      const hasProse = node => [...node.querySelectorAll("p, li, pre, blockquote")]
        .some(block => block.textContent.trim() && eligible(block));
      const editable = parent?.closest('[contenteditable="true"]');
      let scope = editable || scopes.find(hasProse);
      if (!scope && parent?.closest("h1, h2, h3, [role='heading']")) {
        scope = [...document.querySelectorAll('article, main, [role="main"], [role="article"], [itemprop="articleBody"], .mw-parser-output, #mw-content-text')]
          .find(node => eligible(node) && hasProse(node)
            && (parent.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING));
      }
      // Some older articles have paragraphs but no article/main wrapper.
      // A real prose/heading caret still beats the viewport default there.
      if (!scope && parent?.closest("p, li, pre, blockquote, h1, h2, h3, h4, h5, h6")) scope = document.body;
      if (scope && eligible(parent) && caret.getClientRects().length) {
        requestedRange = document.createRange();
        requestedRange.selectNodeContents(scope);
        requestedRange.setStart(caret.startContainer, caret.startOffset);
        readingSource = "cursor";
      }
    }
    const collect = (source, restriction = null) => {
      const plan = { text: "", words: [] };
      if (!source) return plan;
      const walker = document.createTreeWalker(source, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (!node.textContent.trim() || !eligible(node.parentElement)) continue;
        if (restriction && !restriction.intersectsNode(node)) continue;
        for (const match of node.textContent.matchAll(/\S+/gu)) {
          const from = Math.max(match.index, restriction?.startContainer === node ? restriction.startOffset : 0);
          const to = Math.min(match.index + match[0].length, restriction?.endContainer === node ? restriction.endOffset : node.length);
          if (from >= to) continue;
          const range = document.createRange();
          range.setStart(node, from);
          range.setEnd(node, to);
          // Explicit selection/caret intent can include text beyond the viewport.
          // Default page reading remains restricted to rendered on-screen words.
          if (restriction ? !range.getClientRects().length : !visibleRange(range, node)) continue;
          const word = node.textContent.slice(from, to);
          let separator = plan.text ? " " : "";
          const previous = plan.words.at(-1);
          if (previous) {
            const block = "p, div, li, h1, h2, h3, h4, h5, h6, blockquote, section, article, main, header";
            if (previous.range.endContainer.parentElement.closest(block) === node.parentElement.closest(block)) {
              const gap = document.createRange();
              gap.setStart(previous.range.endContainer, previous.range.endOffset);
              gap.setEnd(node, from);
              separator = /\s/.test(gap.toString()) ? " " : "";
            }
          }
          if (readingSource !== "cursor" && plan.text.length + word.length + separator.length > 12000) return plan;
          plan.text += separator;
          const start = plan.text.length;
          plan.text += word;
          if (previous && !separator) {
            previous.range.setEnd(node, to);
            previous.end = plan.text.length;
          } else plan.words.push({ start, end: plan.text.length, range });
        }
      }
      return plan;
    };
    let plan = requestedRange && requestedRange.commonAncestorContainer.isConnected
      ? collect(document.body, requestedRange) : null;
    if (!plan?.words.length && !requestedRange) {
      for (const selector of ["article, [role='article'], [itemprop='articleBody']", "main, [role='main']"]) {
        const plans = [...document.querySelectorAll(selector)]
          .filter(node => eligible(node) && inView(node.getBoundingClientRect()))
          .map(node => collect(node)).filter(item => item.words.length);
        plans.sort((a, b) => b.text.length - a.text.length);
        if (plans[0]) { plan = plans[0]; break; }
      }
      plan ||= collect(document.body);
    }
    plan ||= { text: "", words: [] };
    plan.source = readingSource;
    readingPlan = plan;
    // Keep paragraph identity separate from speech phrases, including inline
    // links/emphasis that split a paragraph into several text nodes.
    for (const word of plan.words) {
      word.paragraph = word.range.startContainer.parentElement.closest(
        "p, li, h1, h2, h3, h4, h5, h6, blockquote, pre, div, section, article, main",
      );
    }
    return plan.text;
  }

  function clearSpokenWord() {
    CSS.highlights?.delete("rw-spoken-word");
    CSS.highlights?.delete("rw-spoken-paragraph");
    shadow?.querySelectorAll(".rw-speaking-word, .rw-speaking-paragraph").forEach(node => node.remove());
  }

  function cancelPageReading() {
    speechGeneration += 1;
    refreshSpeechHighlight = null;
    clearSpokenWord();
    window.speechSynthesis?.cancel();
  }

  function discardSelectedReading() {
    if (readingPlan.source !== "selection" && readingBookmark?.plan.source !== "selection") return false;
    readingBookmark = null;
    readingPlan = { text: "", words: [] };
    // This flag belongs only to Read Aloud. Keep vocabulary/highlighter source
    // snapshots intact so Stop does not break their selection/color toggles.
    readingSelectionSuppressed = true;
    if (floatingTools) floatingTools.clearReadingSource();
    else cancelPageReading();
    return true;
  }

  function getSelectedOrPageTextSelection() {
    rememberPageSelection();
    if (isGoogleDocumentEditor()) return getDocsSelectedText() || lastSelection || "";
    const selection = window.getSelection();
    const inToolbar = selection?.anchorNode?.getRootNode() === shadow;
    return (!inToolbar && selection?.toString().trim()) || getDocsSelectedText() || lastSelection || "";
  }

  function getActionSelection(button) {
    if (selectionAtPointerDown.has(button)) {
      const text = selectionAtPointerDown.get(button);
      selectionAtPointerDown.delete(button);
      return text;
    }
    return getSelectedOrPageTextSelection();
  }

  function requestDocsCanvasWords() {
    const id = crypto.randomUUID();
    let words = [];
    const receive = (event) => {
      try {
        const payload = JSON.parse(event.detail);
        if (payload.id === id && Array.isArray(payload.words)) words = payload.words.map(word => {
          if (!Array.isArray(word.anchor)) return word;
          return { ...word, getRects: () => {
            const requestId = crypto.randomUUID();
            let rect = null;
            const receiveRect = event => {
              try {
                const response = JSON.parse(event.detail);
                if (response.id === requestId && response.rect
                  && ["left", "top", "right", "bottom", "width", "height"].every(key => Number.isFinite(response.rect[key]))) rect = response.rect;
              } catch { /* Untrusted page event. */ }
            };
            document.addEventListener("rw-docs-word-rect-response", receiveRect);
            document.dispatchEvent(new CustomEvent("rw-docs-word-rect-request", {
              detail: JSON.stringify({ id: requestId, anchor: word.anchor }),
            }));
            document.removeEventListener("rw-docs-word-rect-response", receiveRect);
            return rect ? [rect] : [];
          } };
        });
      } catch { /* Page messages are untrusted. */ }
    };
    document.addEventListener("rw-docs-visible-text-response", receive);
    document.dispatchEvent(new CustomEvent("rw-docs-visible-text-request", { detail: id }));
    document.removeEventListener("rw-docs-visible-text-response", receive);
    const labels = [...document.querySelectorAll(".kix-canvas-tile-content [aria-label]")];
    if (labels.length) {
      // Existing Docs accessibility labels may be available even when a canvas
      // was painted outside the observed main-world context. Use the same
      // visible, per-word geometry for reading and selection-based vocabulary.
      const captured = words;
      words = [];
      const context = document.createElement("canvas").getContext("2d");
      for (const node of labels) {
        const text = node.getAttribute("aria-label") || "";
        const rect = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        if (!text.trim() || rect.width <= 0 || rect.height <= 0 || rect.bottom <= 0 || rect.top >= innerHeight
          || rect.right <= 0 || rect.left >= innerWidth || style.visibility === "hidden" || style.opacity === "0") continue;
        if (context) context.font = node.getAttribute("data-font-css") || style.font || "16px Arial";
        const fontSignature = node.getAttribute("data-font-css") || style.font;
        const editor = node.closest?.(".kix-appview-editor");
        const editorBounds = editor?.getBoundingClientRect();
        const docTop = rect.top - (editorBounds?.top || 0) + (editor?.scrollTop || 0);
        const docLeft = rect.left - (editorBounds?.left || 0) + (editor?.scrollLeft || 0);
        const total = context?.measureText(text).width || text.length;
        const measured = value => context?.measureText(value).width ?? value.length;
        for (const match of text.matchAll(/\S+/gu)) {
          const left = rect.left + rect.width * measured(text.slice(0, match.index)) / total;
          const width = rect.width * (measured(text.slice(0, match.index + match[0].length)) - measured(text.slice(0, match.index))) / total;
          if (left + width <= 0 || left >= innerWidth) continue;
          const from = measured(text.slice(0, match.index)) / total;
          const span = width / rect.width;
          const getRects = () => {
            if (!node.isConnected || node.getAttribute("aria-label") !== text) return [];
            const bounds = node.getBoundingClientRect();
            const viewport = editor?.getBoundingClientRect();
            // A recycled label at the same screen position is not necessarily
            // the same document text after scrolling.
            if (editor && (Math.abs(bounds.top - viewport.top + editor.scrollTop - docTop) > 2
              || Math.abs(bounds.left - viewport.left + editor.scrollLeft - docLeft) > 2)) return [];
            const currentStyle = getComputedStyle(node);
            if ((node.getAttribute("data-font-css") || currentStyle.font) !== fontSignature) return [];
            if (!bounds.width || !bounds.height || currentStyle.visibility === "hidden" || currentStyle.opacity === "0") return [];
            const live = { left: bounds.left + bounds.width * from, top: bounds.top,
              width: bounds.width * span, height: bounds.height, bottom: bounds.bottom };
            live.right = live.left + live.width;
            for (let parent = node.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
              const style = getComputedStyle(parent);
              const clip = parent.getBoundingClientRect();
              if (/(auto|scroll|hidden|clip)/.test(style.overflowY) && (live.bottom <= clip.top || live.top >= clip.bottom)) return [];
              if (/(auto|scroll|hidden|clip)/.test(style.overflowX) && (live.right <= clip.left || live.left >= clip.right)) return [];
            }
            return live.bottom > 0 && live.top < innerHeight && live.right > 0 && live.left < innerWidth ? [live] : [];
          };
          words.push({ text: match[0], left, top: rect.top, width, height: rect.height,
            right: left + width, bottom: rect.bottom, getRects });
          if (words.length >= 4000) return words;
        }
      }
      if (!words.length) words = captured;
    }
    return words;
  }

  function getDocsSelectedText() {
    const nativeSelection = document.getSelection?.();
    let frameText = nativeSelection && nativeSelection.anchorNode?.getRootNode() !== shadow
      ? nativeSelection?.toString().trim() || "" : "";
    for (const frame of document.querySelectorAll(".docs-texteventtarget-iframe, .kix-texteventtarget-iframe")) {
      try {
        const selected = frame.contentDocument?.getSelection()?.toString().replace(/[\u200B-\u200D\uFEFF]/gu, "").trim();
        if (selected && /[\p{L}\p{N}\p{M}]/u.test(selected)) frameText ||= selected;
      } catch { /* Never reach into a cross-origin frame. */ }
    }
    // SVG overlay containers can cover the entire page. Only their painted
    // rectangles describe the selected text, not the container's bounds.
    const rects = [...document.querySelectorAll(".kix-selection-overlay, .kix-canvas-tile-selection")]
      .flatMap(node => {
        const leaves = node.matches("rect") ? [node] : [...node.querySelectorAll("rect")];
        return leaves.length ? leaves : [node];
      })
      .filter(node => getComputedStyle(node).visibility !== "hidden" && getComputedStyle(node).opacity !== "0")
      .flatMap(node => [...node.getClientRects()]).filter(rect => rect.width > 0 && rect.height > 0);
    if (!rects.length) return frameText;
    const seen = new Set();
    const selectedWords = requestDocsCanvasWords().filter(word => typeof word.text === "string" && rects.some(rect =>
      Math.min(rect.right, word.right) - Math.max(rect.left, word.left) > Math.min(4, word.width * 0.15)
      && Math.min(rect.bottom, word.bottom) - Math.max(rect.top, word.top) > word.height / 2))
      .filter(word => {
        const key = `${word.text}:${Math.round(word.left * 2)}:${Math.round(word.top * 2)}`;
        if (seen.has(key)) return false;
        seen.add(key); return true;
      });
    if (selectedWords.length) lastDocsSelectedWords = selectedWords;
    return selectedWords.map(word => word.text).join(" ").trim() || frameText;
  }

  function rememberPageSelection() {
    if (selectionSnapshotLocked) return;
    if (isGoogleDocumentEditor()) {
      lastDocsSelectedWords = [];
      docsReadingCaret = null;
      const text = getDocsSelectedText();
      if (text) {
        if (text !== lastSelection) selectionRevision += 1;
        lastSelection = text;
        floatingTools?.captureVocabularySelection(text);
      } else {
        lastSelection = "";
        discardSelectedReading();
        // Never choose between multiple collaborator carets.
        const carets = [...document.querySelectorAll(".kix-cursor-caret")].filter(node => {
          const rect = node.getBoundingClientRect();
          const style = getComputedStyle(node);
          return rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight
            && style.visibility !== "hidden" && style.display !== "none";
        });
        if (carets.length === 1) docsReadingCaret = carets[0];
      }
      return;
    }
    const selection = window.getSelection();
    if (selection?.anchorNode?.getRootNode() === shadow) return;
    const focused = document.activeElement;
    if (focused?.matches('textarea, input:not([type]), input[type="text"], input[type="search"], input[type="url"], input[type="tel"]')
      && !/password|cc-/i.test(focused.autocomplete || "") && typeof focused.selectionStart === "number") {
      readingInput = { node: focused, start: focused.selectionStart, end: focused.selectionEnd };
      selectedRange = null;
      readingCaretRange = null;
    } else if (selection?.rangeCount && selection.anchorNode?.getRootNode() !== shadow
      && selection.isCollapsed && selection.anchorNode?.nodeType === Node.TEXT_NODE) {
      readingCaretRange = selection.getRangeAt(0).cloneRange();
      readingInput = null;
      selectedRange = null;
      lastSelection = "";
    }
    const inputText = focused?.matches('textarea, input:not([type]), input[type="text"], input[type="search"]')
      && !/password|cc-/i.test(focused.autocomplete || "") && typeof focused.selectionStart === "number"
      ? focused.value.slice(focused.selectionStart, focused.selectionEnd) : "";
    const text = (inputText || selection?.toString() || "").replace(/[\u200B-\u200D\uFEFF]/gu, "").trim();
    if (text) {
      if (text !== lastSelection) selectionRevision += 1;
      lastSelection = text;
      floatingTools?.captureVocabularySelection(text);
      selectedRange = !inputText && selection.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
      if (selectedRange) {
        readingInput = null;
        readingCaretRange = null;
      }
    } else {
      selectedRange = null;
      discardSelectedReading();
      const docsSelected = getDocsSelectedText();
      if (docsSelected) {
        if (docsSelected !== lastSelection) selectionRevision += 1;
        lastSelection = docsSelected;
      }
    }
  }

  function showNotice(text) {
    if (!shadow) return;
    const notice = shadow.querySelector(".rw-notice");
    if (!notice) return;
    notice.textContent = text;
    notice.hidden = false;
    clearTimeout(showNotice.timeout);
    showNotice.timeout = window.setTimeout(() => { notice.hidden = true; }, 2600);
  }

  function savePosition() {
    if (preferredLauncherPosition) chrome.storage.local.set({ launcherPosition: preferredLauncherPosition });
  }

  function visibleViewport() {
    const viewport = window.visualViewport;
    const left = viewport?.offsetLeft ?? 0;
    const top = viewport?.offsetTop ?? 0;
    const width = viewport?.width ?? window.innerWidth;
    const height = viewport?.height ?? window.innerHeight;
    return { left, top, right: left + width, bottom: top + height, width, height };
  }

  function clampPosition(left, top) {
    const launcherSize = 48;
    const viewport = visibleViewport();
    return {
      left: Math.max(viewport.left + 8, Math.min(viewport.right - launcherSize - 8, left)),
      top: Math.max(viewport.top + 8, Math.min(viewport.bottom - launcherSize - 8, top)),
    };
  }

  function positionHost() {
    if (!launcherHost || !preferredLauncherPosition) return;
    // Viewport constraints are temporary; only an explicit user move changes
    // the preferred placement used when the viewport grows or pans back.
    const position = clampPosition(preferredLauncherPosition.left, preferredLauncherPosition.top);
    launcherPosition = position;
    launcherHost.style.setProperty("--rw-left", `${position.left}px`);
    launcherHost.style.setProperty("--rw-top", `${position.top}px`);
    positionPanel();
  }

  function positionPanel() {
    const panel = shadow?.querySelector(".rw-panel");
    if (!panel || panel.hidden || !launcherPosition) return;
    const viewport = visibleViewport();
    // Media queries follow the layout viewport, not the smaller visual
    // viewport at pinch zoom. Reserve room for a full choice when it is short.
    panel.classList.toggle("rw-compact", viewport.height < 240);
    const width = Math.max(0, Math.min(304, viewport.width - 16));
    panel.style.width = `${width}px`;
    panel.style.maxHeight = `${Math.max(0, Math.min(viewport.height * 0.9, viewport.height - 16))}px`;
    const height = panel.getBoundingClientRect().height;
    const right = launcherPosition.left + 48 + 12 + width;
    const left = right > viewport.right
      ? launcherPosition.left - width - 12
      : launcherPosition.left;
    const below = launcherPosition.top + 54;
    const above = launcherPosition.top - height - 12;
    const top = below + height > viewport.bottom - 8 && above >= viewport.top + 8 ? above : below;
    panel.style.left = `${Math.max(viewport.left + 8, Math.min(viewport.right - width - 8, left))}px`;
    panel.style.top = `${Math.max(viewport.top + 8, Math.min(viewport.bottom - height - 8, top))}px`;
  }

  function keepFocusedControlVisible(event) {
    const control = event.target;
    const scrollContainer = control.closest(".rw-category-list, .rw-tool-list, .rw-active-body");
    if (!scrollContainer) return;
    let attempts = 0;
    const revealFocusedControl = () => {
      if (!control.isConnected) return;
      const controlRect = control.getBoundingClientRect();
      const containerRect = scrollContainer.getBoundingClientRect();
      let needsAnotherPass = false;
      if (controlRect.top < containerRect.top) {
        scrollContainer.scrollTop -= containerRect.top - controlRect.top;
        needsAnotherPass = true;
      } else if (controlRect.bottom > containerRect.bottom) {
        scrollContainer.scrollTop += controlRect.bottom - containerRect.bottom;
        needsAnotherPass = true;
      }
      if (needsAnotherPass && attempts++ < 2) requestAnimationFrame(revealFocusedControl);
    };
    requestAnimationFrame(revealFocusedControl);
  }

  function updateMaskOverlay() {
    const overlay = shadow?.querySelector(".rw-mask-band");
    if (!overlay) return;
    overlay.hidden = !maskActive;
    if (!maskActive) return;
    const top = Math.max(0, Math.min(
      window.innerHeight - maskSettings.height,
      window.innerHeight * maskSettings.position - maskSettings.height / 2,
    ));
    overlay.style.top = `${top}px`;
    overlay.style.height = `${maskSettings.height}px`;
    const colors = { charcoal: "38, 32, 49", lavender: "53, 42, 76", blue: "29, 57, 75" };
    overlay.style.setProperty("--rw-mask-shade", `rgba(${colors[maskSettings.shade] || colors.charcoal}, ${maskSettings.opacity})`);
  }

  function handleMaskSetting(event) {
    const setting = event.target.closest("[data-mask-setting]")?.dataset.maskSetting;
    if (!setting) return;
    if (setting === "position") maskSettings.position = Number(event.target.value) / 100;
    if (setting === "height") maskSettings.height = Number(event.target.value);
    if (setting === "shade") maskSettings.shade = event.target.value;
    if (setting === "opacity") maskSettings.opacity = Number(event.target.value) / 100;
    updateMaskOverlay();
    chrome.storage.local.set({ maskSettings });
  }

  function handleHighlightSetting(event) {
    if (event.target.matches("[data-highlight-color]")) {
      selectedHighlightColor = event.target.value;
      chrome.storage.local.set({ selectedHighlightColor });
    }
  }

  function highlightBucket(color) {
    return `rw-highlight-${color}`;
  }

  function ensureHighlightStyles() {
    if (document.getElementById("rw-reimagined-highlight-style")) return;
    const style = document.createElement("style");
    style.id = "rw-reimagined-highlight-style";
    style.textContent = `
      ::highlight(rw-highlight-yellow) { background-color: #ffe37a; color: #211d26; }
      ::highlight(rw-highlight-blue) { background-color: #b9defa; color: #211d26; }
      ::highlight(rw-highlight-pink) { background-color: #f7cde1; color: #211d26; }
      ::highlight(rw-highlight-green) { background-color: #cce9c5; color: #211d26; }
    `;
    (document.head || document.documentElement).append(style);
  }

  function addPageHighlight(id, color, range) {
    if (!window.CSS?.highlights || typeof window.Highlight !== "function") return false;
    ensureHighlightStyles();
    const savedRange = range.cloneRange();
    appliedHighlightRanges.set(id, { color, range: savedRange });
    const bucket = highlightBucket(color);
    const existing = window.CSS.highlights.get(bucket);
    const ranges = existing ? [...existing] : [];
    if (!ranges.some((item) => item.startContainer === savedRange.startContainer
      && item.startOffset === savedRange.startOffset
      && item.endContainer === savedRange.endContainer
      && item.endOffset === savedRange.endOffset)) {
      ranges.push(savedRange);
    }
    window.CSS.highlights.set(bucket, new window.Highlight(...ranges));
    return true;
  }

  function removePageHighlight(id) {
    if (docsHighlights.delete(id)) { paintDocsHighlights(); return; }
    const existing = appliedHighlightRanges.get(id);
    if (!existing || !window.CSS?.highlights || typeof window.Highlight !== "function") return;
    appliedHighlightRanges.delete(id);
    for (const color of ["yellow", "blue", "pink", "green"]) {
      const bucket = highlightBucket(color);
      const ranges = [...appliedHighlightRanges.values()]
        .filter((item) => item.color === color)
        .map((item) => item.range);
      if (ranges.length) window.CSS.highlights.set(bucket, new window.Highlight(...ranges));
      else window.CSS.highlights.delete(bucket);
    }
  }

  function recolorPageHighlight(id, color) {
    if (docsHighlights.has(id) && ["pink", "yellow", "blue", "green"].includes(color)) {
      docsHighlights.get(id).color = color;
      paintDocsHighlights();
      return;
    }
    const existing = appliedHighlightRanges.get(id);
    if (!existing) return;
    removePageHighlight(id);
    addPageHighlight(id, color, existing.range);
  }

  function findTextRange(quote) {
    if (!quote || !document.body) return null;
    const normalizedQuote = String(quote).replace(/\s+/gu, " ").trim();
    if (!normalizedQuote) return null;

    const blockTags = new Set([
      "ADDRESS", "ARTICLE", "ASIDE", "BLOCKQUOTE", "DD", "DIV", "DL", "DT",
      "FIELDSET", "FIGCAPTION", "FIGURE", "FOOTER", "FORM", "H1", "H2", "H3",
      "H4", "H5", "H6", "HEADER", "HR", "LI", "MAIN", "NAV", "OL", "P",
      "PRE", "SECTION", "TABLE", "TR", "UL",
    ]);
    const blockContainer = (node) => {
      let element = node.parentElement;
      while (element && element !== document.body) {
        if (blockTags.has(element.tagName)) return element;
        element = element.parentElement;
      }
      return document.body;
    };
    const excludedSelector = [
      "script", "style", "noscript", "textarea", "input", "select",
      "[hidden]", "[aria-hidden='true']", "[role='navigation']", "[role='advertisement']",
      ".advertisement", ".ad-container", "#rw-reimagined-floating-toolbar",
    ].join(", ");
    const text = [];
    const starts = [];
    const ends = [];
    const append = (value, start, end) => {
      if (/\s/u.test(value)) {
        if (text[text.length - 1] === " ") {
          ends[ends.length - 1] = end;
          return;
        }
        value = " ";
      }
      text.push(value);
      starts.push(start);
      ends.push(end);
    };
    let previousNode = null;
    let previousBlock = null;
    const isExcluded = (element) => {
      if (element.matches(excludedSelector)) return true;
      const style = window.getComputedStyle(element);
      return style.display === "none"
        || style.visibility === "hidden"
        || style.visibility === "collapse"
        || style.contentVisibility === "hidden";
    };
    if (isExcluded(document.body) || isExcluded(document.documentElement)) return null;
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
      {
        acceptNode(candidate) {
          if (candidate.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
          if (!isExcluded(candidate)) return NodeFilter.FILTER_SKIP;
          // Prune excluded subtrees, but keep a boundary even for empty elements.
          text.push("\u0000");
          starts.push(null);
          ends.push(null);
          previousNode = null;
          previousBlock = null;
          return NodeFilter.FILTER_REJECT;
        },
      },
    );
    let node;
    while ((node = walker.nextNode())) {
      const currentBlock = blockContainer(node);
      if (previousNode && currentBlock !== previousBlock) {
        append(
          " ",
          { node: previousNode, offset: previousNode.nodeValue.length },
          { node, offset: 0 },
        );
      }
      for (let offset = 0; offset < node.nodeValue.length; offset += 1) {
        append(
          node.nodeValue[offset],
          { node, offset },
          { node, offset: offset + 1 },
        );
      }
      previousNode = node;
      previousBlock = currentBlock;
    }

    const index = text.join("").indexOf(normalizedQuote);
    if (index < 0) return null;
    const start = starts[index];
    const end = ends[index + normalizedQuote.length - 1];
    if (!start?.node || !end?.node) return null;
    try {
      const range = document.createRange();
      range.setStart(start.node, start.offset);
      range.setEnd(end.node, end.offset);
      return range;
    } catch {
      // The page may have changed while restoration was running.
      return null;
    }
  }

  async function restorePageHighlights() {
    if (!window.CSS?.highlights || typeof window.Highlight !== "function") return;
    const restoreVersion = ++highlightRestoreVersion;
    const { collectedHighlights = [] } = await chrome.storage.local.get("collectedHighlights");
    if (restoreVersion !== highlightRestoreVersion) return;

    appliedHighlightRanges.clear();
    for (const color of ["yellow", "blue", "pink", "green"]) {
      window.CSS.highlights.delete(highlightBucket(color));
    }
    if (!Array.isArray(collectedHighlights)) return;

    const restoredIds = new Set();
    for (const item of collectedHighlights) {
      if (!item || typeof item !== "object" || Array.isArray(item)
        || item.applied !== true
        || item.pageUrl !== location.href
        || typeof item.id !== "string"
        || !item.id.trim()
        || typeof item.text !== "string"
        || !item.text.trim()
        || restoredIds.has(item.id)
        || !["yellow", "blue", "pink", "green"].includes(item.color)) continue;
      const range = findTextRange(item.text);
      if (range) {
        addPageHighlight(item.id, item.color, range);
        restoredIds.add(item.id);
      }
    }
  }

  function isExtensionMutationNode(node) {
    return node.nodeType === Node.ELEMENT_NODE
      && (node.id === "rw-reimagined-floating-toolbar"
        || node.id === "rw-reimagined-highlight-style");
  }

  function mutationAffectsPageText(record) {
    const targetElement = record.target.nodeType === Node.ELEMENT_NODE
      ? record.target
      : record.target.parentElement;
    if (targetElement?.closest("#rw-reimagined-floating-toolbar, #rw-reimagined-highlight-style")) return false;

    const contentRoot = document.querySelector("article, main, [role='main']") || document.body;
    if (contentRoot === document.body) return true;
    if (contentRoot.contains(record.target)) return true;
    if (record.type !== "childList") return false;
    return [...record.addedNodes, ...record.removedNodes].some((node) => {
      if (isExtensionMutationNode(node)) return false;
      if (node.nodeType !== Node.ELEMENT_NODE) return false;
      return node.matches("article, main, [role='main']")
        || node.querySelector("article, main, [role='main']");
    });
  }

  function watchForPageContentChanges() {
    if (typeof MutationObserver !== "function" || !document.body) return;
    pageContentObserver?.disconnect();
    pageContentObserver = new MutationObserver((records) => {
      if (!records.some(mutationAffectsPageText)) return;
      window.clearTimeout(highlightRestoreTimer);
      highlightRestoreTimer = window.setTimeout(() => {
        restorePageHighlights().catch((error) => console.warn("Could not restore saved page highlights.", error));
      }, 80);
    });
    pageContentObserver.observe(document.body, {
      childList: true,
      characterData: true,
      subtree: true,
    });
  }

  function paintDocsHighlights() {
    const existing = [...(shadow?.querySelectorAll(".rw-student-highlight") || [])];
    let used = 0;
    const colors = { pink: "#f7cde166", yellow: "#ffe37a66", blue: "#b9defa88", green: "#cce9c588" };
    // Resolve all canvas anchors from one fresh snapshot, rather than scanning
    // every Docs canvas again for every highlighted word on every mutation.
    const canvasWords = [...docsHighlights.values()].some(item => item.words.some(word => word.anchor))
      ? requestDocsCanvasWords() : [];
    const candidates = new Map();
    const anchorKey = anchor => JSON.stringify([anchor[2], anchor[3], anchor[8]]);
    for (const word of canvasWords) if (word.anchor) {
      const key = anchorKey(word.anchor);
      if (!candidates.has(key)) candidates.set(key, []);
      candidates.get(key).push(word);
    }
    for (const { color, words } of docsHighlights.values()) for (const word of words) {
      let rects;
      if (word.anchor) {
        const matches = (candidates.get(anchorKey(word.anchor)) || []).filter(live =>
          [4, 5, 6, 7].every(index => Math.abs(live.anchor[index] - word.anchor[index]) <= 2));
        const positions = new Set(matches.map(live => `${Math.round(live.left)}:${Math.round(live.top)}`));
        rects = matches.length && positions.size === 1 ? [matches[0]] : [];
      } else rects = word.getRects?.() || [];
      for (const rect of rects) {
        if (rect.bottom <= 0 || rect.top >= innerHeight || !rect.width) continue;
        if (used >= 1000) break;
        const mark = existing[used] || document.createElement("div");
        used++;
        mark.className = "rw-student-highlight";
        mark.setAttribute("aria-hidden", "true");
        const style = `position:fixed;pointer-events:none;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;background:${colors[color]};border-radius:2px;`;
        if (mark.style.cssText !== style) mark.style.cssText = style;
        if (!mark.isConnected) shadow?.append(mark);
      }
    }
    existing.slice(used).forEach(node => node.remove());
  }

  async function saveHighlightSelection(applyToPage = false, color = selectedHighlightColor) {
    // An older asynchronous restoration must not overwrite a new user action.
    highlightRestoreVersion += 1;
    if (!["pink", "yellow", "blue", "green"].includes(color)) return { ok: false, message: "Choose a highlight color." };
    const text = getSelectedOrPageTextSelection();
    const range = selectedRange?.cloneRange() || null;
    const docsEditor = isGoogleDocumentEditor();
    const docsWords = docsEditor && lastDocsSelectedWords.map(word => word.text).join(" ").trim() === text
      && lastDocsSelectedWords.every(word => word.getRects?.().length)
      ? lastDocsSelectedWords : [];
    const fail = message => { showNotice(message); return { ok: false, message }; };
    if (!text) {
      return fail("Select text on the page first.");
    }
    if (applyToPage && range && (!range.startContainer.isConnected || range.collapsed
      || range.toString().replace(/[\u200B-\u200D\uFEFF]/gu, "").replace(/\s+/gu, " ").trim()
        !== text.replace(/\s+/gu, " ").trim())) {
      return fail("The selected text has changed. Select it again before highlighting.");
    }
    if (applyToPage && !range && !docsWords.length) {
      return fail(docsEditor
        ? "Google Docs has not exposed verified positions for this selection. Reload the Doc and select visible text again. Highlighting is unavailable here until those positions can be verified."
        : "Select visible text again so the highlight can be applied.");
    }
    const sameRange = candidate => range && candidate
      && candidate.startContainer === range.startContainer && candidate.startOffset === range.startOffset
      && candidate.endContainer === range.endContainer && candidate.endOffset === range.endOffset;
    const sameDocsWords = saved => saved.words.length === docsWords.length && docsWords.length
      && saved.words.every((word, index) => {
        const next = docsWords[index];
        if (word.text !== next.text) return false;
        if (word.anchor && next.anchor) return [2, 3, 4, 5, 6, 7, 8].every(key => word.anchor[key] === next.anchor[key]);
        const a = word.getRects?.()[0], b = next.getRects?.()[0];
        return a && b && Math.abs(a.left - b.left) < 1 && Math.abs(a.top - b.top) < 1;
      });
    const matching = !applyToPage ? [] : docsWords.length
      ? [...docsHighlights].filter(([, item]) => sameDocsWords(item))
      : [...appliedHighlightRanges].filter(([, item]) => sameRange(item.range));
    const previous = matching[0];
    if (previous) {
      const [id, item] = previous;
      const removing = item.color === color;
      const response = await chrome.runtime.sendMessage({
        type: removing ? "REMOVE_HIGHLIGHT" : "UPDATE_HIGHLIGHT", id, color,
      }).catch(() => ({ ok: false }));
      if (!response?.ok) return fail("Could not update this highlight. Please try again.");
      highlightRestoreVersion += 1;
      if (removing) { discardSelectedReading(); removePageHighlight(id); }
      else recolorPageHighlight(id, color);
      // Older builds could save several overlapping colors for this exact
      // selection. Collapse those too, so toggling off truly clears the text.
      for (const [duplicate] of matching.slice(1)) {
        const removed = await chrome.runtime.sendMessage({ type: "REMOVE_HIGHLIGHT", id: duplicate })
          .catch(() => ({ ok: false }));
        if (!removed?.ok) return fail("Some overlapping highlights could not be removed. Please try again.");
        removePageHighlight(duplicate);
      }
      const message = removing ? "Highlight removed." : "Highlight color changed and saved.";
      showNotice(message);
      return { ok: true, message };
    }
    if (docsWords.length && docsWords.length + [...docsHighlights.values()].reduce((sum, item) => sum + item.words.length, 0) > 1000) {
      return fail("Highlight a shorter passage. This tab supports up to 1,000 highlighted Docs words.");
    }
    const id = crypto.randomUUID();
    if (applyToPage && docsWords.length) {
      docsHighlights.set(id, { color, words: docsWords });
      paintDocsHighlights();
    } else if (applyToPage && !addPageHighlight(id, color, range)) {
      return fail("This browser does not support the page highlighter.");
    }
    if (applyToPage && range && !docsWords.length) {
      // Chrome paints native selection over CSS highlights. Preserve the source
      // Range for toggling, but expose the student's chosen color immediately.
      selectionSnapshotLocked = true;
      window.getSelection()?.removeAllRanges();
    }
    selectedHighlightColor = color;
    const response = await chrome.runtime.sendMessage({
      type: "SAVE_HIGHLIGHT",
      item: {
        id,
        text,
        color,
        pageUrl: location.href,
        source: document.title || location.hostname,
        applied: applyToPage && !docsWords.length,
      },
    }).catch(() => ({ ok: false, message: "Could not save this highlight. Please try again." }));
    if (!response?.ok) {
      removePageHighlight(id);
      return fail(response?.message || "Could not save this highlight.");
    }
    highlightRestoreVersion += 1;
    if (applyToPage && !docsWords.length) addPageHighlight(id, color, range);
    const message = docsWords.length ? "Text highlighted in this tab; quote saved. Docs color overlays reset on page reload."
      : applyToPage ? "Text highlighted and saved." : "Selection saved to Collected Highlights.";
    showNotice(message);
    return { ok: true, message };
  }

  function panelHeader(title, subtitle, back = false) {
    return `
      <div class="rw-panel-header">
        ${back ? '<button class="rw-back" type="button" data-action="back" aria-label="Back to main toolbar">‹ Back</button>' : ""}
        <div class="rw-title-group"><strong id="rw-panel-title" role="heading" aria-level="2">${escapeHtml(title)}</strong><span id="rw-panel-purpose">${escapeHtml(subtitle)}</span></div>
        <button class="rw-close" type="button" data-action="close" aria-label="Close toolbar menu">×</button>
      </div>`;
  }

  function categoryIcon(categoryId) {
    const paths = {
      reading: '<path d="M12 6.5c-2.3-1.8-5-2.1-8-1.4v12c3-.8 5.7-.4 8 1.4m0-12c2.3-1.8 5-2.1 8-1.4v12c-3-.8-5.7-.4-8 1.4m0-12v12"/>',
      writing: '<path d="m4 16.5-.8 4 4-.8L19 8a2.1 2.1 0 0 0-3-3L4 16.5Zm9.8-9.8 3 3"/>',
      studying: '<path d="m2.5 9 9.5-5 9.5 5-9.5 5-9.5-5Zm4 2.2v5.1c3.5 2.3 7.5 2.3 11 0v-5.1M21.5 9v6"/>',
    };
    return `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${paths[categoryId] || paths.studying}</svg>`;
  }

  function categoryContent() {
    const icons = {
      "read-aloud": '<path d="M4 9v6h4l5 4V5L8 9H4Zm12-1c2 2 2 6 0 8m3-11c4 4 4 10 0 14"/>',
      "speech-input": '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3m-4 0h8"/>',
      "typing-notes": '<path d="M12 4H5v16h14v-7M9 8h3m-3 4h2m-2 4h6m-2-5 6-7 3 3-7 6-3 1 1-3Z"/>',
      highlight: '<path d="m5 15 9-11 6 5-9 11-6-5ZM4 20h8M12 7l6 5"/>',
      dictionary: '<path d="M10 5H4v15h12v-6m2-4 4 4"/><circle cx="15" cy="6" r="4"/><path d="M7 10h3m-3 4h5"/>',
      "ai-assistant": '<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Z"/>',
    };
    return `
      ${panelHeader("Read&Write", "Your everyday tools")}
      <div class="rw-list-wrap">
        <div class="rw-category-list">
        <div class="rw-primary-tools" aria-label="Primary tools">
          ${[
            ["read-aloud", "Aa", "Read Aloud", "Listen to selected text or this page"],
            ["speech-input", "Vt", "Voice to Text", "Dictate into a page field or transcript"],
            ["typing-notes", "N", "Typing Notes", "Keep a note beside this webpage"],
            ["highlight", "H", "Highlight", "Highlight selected text in pink, yellow, blue, or green"],
            ["dictionary", "V", "Vocabulary Search", "Find a word definition on request"],
            ["ai-assistant", "AI", "AI Assistant", "Unavailable until an AI service is connected"],
          ].filter(([id]) => id !== "ai-assistant" || aiEnabled).map(([id, icon, label, description]) => `
            <button class="rw-primary-tool" type="button" data-action="primary-tool" data-id="${id}" aria-label="${label}: ${description}">
              <span class="rw-tool-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${icons[id] || icon}</svg></span><span class="rw-copy"><strong>${label}</strong><small>${description}</small></span><span class="rw-state" data-primary-state="${id}"></span>
            </button>`).join("")}
        </div>
          ${secondaryCategoriesVisible ? categories.map((category) => `
            <button class="rw-category" type="button" data-action="category" data-id="${category.id}">
              <span class="rw-category-icon" aria-hidden="true">${categoryIcon(category.id)}</span>
              <span class="rw-copy"><strong>${escapeHtml(category.label)}</strong><small>${escapeHtml(category.description)}</small></span>
              <span class="rw-arrow" aria-hidden="true">›</span>
            </button>`).join("") : ""}
        </div>
        <p class="rw-list-continuation" role="status" aria-live="polite" hidden>${secondaryCategoriesVisible ? "More categories below" : "More tools below"}</p>
      </div>`;
  }

  function toolListContent(category) {
    return `
      ${panelHeader(category.label, category.description, true)}
      <div class="rw-list-wrap">
        <div class="rw-tool-list">
          ${category.tools.map((tool) => `
            <button class="rw-tool" type="button" data-action="select-tool" data-id="${tool.id}" ${tool.ready === false ? "disabled" : ""}>
              <span class="rw-tool-icon" aria-hidden="true">${escapeHtml(tool.icon)}</span>
              <span class="rw-copy"><strong>${escapeHtml(tool.label)}</strong><small>${escapeHtml(tool.description)}</small></span>
              <span class="rw-state ${tool.ready === false ? "is-planned" : ""}">${escapeHtml(tool.state)}</span>
            </button>`).join("")}
        </div>
        <p class="rw-list-continuation" role="status" aria-live="polite" hidden>More tools below</p>
      </div>`;
  }

  function updateListContinuation() {
    if (!shadow) return;
    for (const list of shadow.querySelectorAll(".rw-category-list, .rw-tool-list")) {
      const cue = list.parentElement?.querySelector(".rw-list-continuation");
      if (!cue) continue;
      // Focus outlines can extend scrollHeight beyond the last choice. Only
      // announce more choices when actual content remains below the viewport.
      const lastChoice = list.lastElementChild;
      const hasMoreBelow = lastChoice
        && lastChoice.getBoundingClientRect().bottom > list.getBoundingClientRect().bottom + 1;
      cue.hidden = !hasMoreBelow;
    }
  }

  function updatePrimaryStates() {
    const states = floatingTools?.getStates?.() || {};
    for (const button of shadow?.querySelectorAll("[data-action=primary-tool]") || []) {
      const state = states[button.dataset.id] || "";
      button.setAttribute("aria-pressed", String(Boolean(state)));
      button.querySelector("[data-primary-state]").textContent =
        state || (button.dataset.id === "ai-assistant" ? "Not connected" : "");
    }
  }

  function activeContent(tool) {
    const guidance = {
      "read-aloud": "Listen to selected text or readable page text. Voice and speed are set in dashboard Settings.",
      simplify: "Compare your text with limited local phrase and vocabulary changes. It does not check meaning.",
      "key-sentences": "See a local word-frequency estimate. It is not a contextual or AI analysis.",
      "speech-input": "Open the writing workspace to dictate at the text cursor. Browser speech processing may apply.",
      "word-prediction": "Open the writing workspace for limited on-device suggestions.",
      "check-it": "Open the writing workspace for a limited set of local spelling and grammar suggestions.",
      dictionary: "Choose a supported language in the dashboard, then look up one word. The provider receives that word, not the page or its URL.",
      "screen-masking": "Dim the page outside the reading band. The overlay does not intercept pointer or text-selection events.",
      highlighters: "Apply a color to selected text using the browser highlighter API; page markup is not rewritten.",
      "collect-highlights": "Save selected text, source, date, and color in your local study list.",
      "highlights-library": "Open your collected study highlights.",
      help: "Review quick steps and honest feature limitations.",
      vocabulary: "Select a word or phrase on the page, then save it to your collection.",
      "passage-notes": "Bring the selected passage into your Reading notes.",
      "study-notes": "Bring the selected passage into your study session.",
      "saved-words": "Open your vocabulary collection in the dashboard.",
      dashboard: "Open the full student dashboard in a new tab.",
      settings: "Adjust your reading preferences in the dashboard.",
    }[tool.id] || tool.description;
    const actionLabel = {
      "read-aloud": "Read selection or page",
      simplify: "Simplify selection or page",
      "key-sentences": "Find key sentences",
      "speech-input": "Open Talk & Type",
      "word-prediction": "Open Word Prediction",
      "check-it": "Open Check It",
      dictionary: "Look up selected word",
      "screen-masking": maskActive ? "Turn off reading mask" : "Turn on reading mask",
      highlighters: "Highlight selected text",
      "collect-highlights": "Collect selected text",
      "highlights-library": "Open Collected Highlights",
      help: "Open Help & Tutorials",
      vocabulary: "Save selected vocabulary",
      "passage-notes": "Open passage notes",
      "study-notes": "Open study session",
      "saved-words": "Open Saved Words",
      dashboard: "Open dashboard",
      settings: "Open settings",
    }[tool.id] || "Open tool";
    const speechControls = tool.id === "read-aloud"
      ? `<p class="rw-reading-status" aria-live="polite">Ready to read selected text or this page.</p>
         <div class="rw-speech-controls">
           <button class="rw-secondary" type="button" data-action="pause-reading">Pause</button>
           <button class="rw-secondary" type="button" data-action="resume-reading">Resume</button>
           <button class="rw-secondary" type="button" data-action="restart-reading">Restart</button>
           <button class="rw-text-button" type="button" data-action="stop-reading">Stop</button>
         </div>`
      : "";
    const resultArea = ["simplify", "key-sentences"].includes(tool.id)
      ? `<div class="rw-result-wrap">
          <label for="rw-result">Local result</label>
          <textarea id="rw-result" readonly placeholder="Run the tool to see a result.">${escapeHtml(activeResult)}</textarea>
          ${activeOriginal ? `<details class="rw-original"><summary>View original passage</summary><p>${escapeHtml(activeOriginal)}</p></details>` : ""}
          ${activeResult ? '<button class="rw-secondary rw-copy-result" type="button" data-action="copy-result">Copy result</button>' : ""}
          <p class="rw-footnote">Local heuristic only. Review the result; it may miss meaning or context.</p>
        </div>`
      : "";
    const maskControls = tool.id === "screen-masking"
      ? `<div class="rw-mask-controls">
          <label>Reading area position <input type="range" min="0" max="100" value="${Math.round(maskSettings.position * 100)}" data-mask-setting="position" aria-label="Reading area vertical position"></label>
          <label>Reading area height <input type="range" min="36" max="160" step="4" value="${maskSettings.height}" data-mask-setting="height" aria-label="Reading area height"></label>
          <label>Outside shade <select data-mask-setting="shade" aria-label="Reading mask shade">
            <option value="charcoal" ${maskSettings.shade === "charcoal" ? "selected" : ""}>Soft charcoal</option>
            <option value="lavender" ${maskSettings.shade === "lavender" ? "selected" : ""}>Lavender</option>
            <option value="blue" ${maskSettings.shade === "blue" ? "selected" : ""}>Blue</option>
          </select></label>
          <label>Shade transparency <input type="range" min="10" max="65" value="${Math.round(maskSettings.opacity * 100)}" data-mask-setting="opacity" aria-label="Reading mask transparency"></label>
        </div>`
      : "";
    const highlightControls = ["highlighters", "collect-highlights"].includes(tool.id)
      ? `<label class="rw-highlight-color">Highlight color
          <select data-highlight-color aria-label="Highlight color">
            <option value="yellow" ${selectedHighlightColor === "yellow" ? "selected" : ""}>Yellow · important</option>
            <option value="blue" ${selectedHighlightColor === "blue" ? "selected" : ""}>Blue · definition</option>
            <option value="pink" ${selectedHighlightColor === "pink" ? "selected" : ""}>Pink · question</option>
            <option value="green" ${selectedHighlightColor === "green" ? "selected" : ""}>Green · main idea</option>
          </select>
        </label>`
      : "";
    return `
      ${panelHeader(tool.label, "Active tool", true)}
      <div class="rw-active-body">
        <p class="rw-guidance" id="rw-panel-guidance">${escapeHtml(guidance)}</p>
        <button class="rw-primary" type="button" data-action="run-tool">${escapeHtml(actionLabel)}</button>
        ${maskControls}
        ${highlightControls}
        ${speechControls}
        ${resultArea}
        <div class="rw-active-footer">
          <button class="rw-secondary" type="button" data-action="categories">Switch tools</button>
          <button class="rw-text-button" type="button" data-action="deactivate">Deactivate</button>
        </div>
      </div>`;
  }

  function render() {
    if (!shadow) return;
    listSearch = { text: "", time: 0, choice: null };
    positionHost();
    const launcher = shadow.querySelector(".rw-launcher");
    const icon = currentTool()?.icon || "rw";
    const label = currentTool()?.label;
    const openLabel = label ? `Open ${label} controls` : "Open Read&Write toolbar";
    launcher.querySelector(".rw-launcher-icon").textContent = icon;
    launcher.setAttribute("aria-label", panelMode === "closed" ? openLabel : "Close Read&Write menu");
    launcher.title = panelMode === "closed" ? openLabel : "Close menu";
    launcher.setAttribute("aria-expanded", String(panelMode !== "closed"));

    const panel = shadow.querySelector(".rw-panel");
    if (panelMode === "closed") {
      panel.hidden = true;
      panel.innerHTML = "";
      return;
    }
    panel.hidden = false;
    if (panelMode === "categories") panel.innerHTML = categoryContent();
    else if (panelMode === "category") {
      const category = categories.find((item) => item.id === selectedCategory) || categories[0];
      panel.innerHTML = toolListContent(category);
    } else {
      const tool = currentTool();
      if (!tool) {
        activeTool = null;
        panelMode = "categories";
        panel.innerHTML = categoryContent();
      } else {
        panel.innerHTML = activeContent(tool);
      }
    }
    // Focus enters this non-modal dialog after navigation. Its current heading
    // and purpose provide context without a second, competing live announcement.
    panel.setAttribute("aria-describedby", panelMode === "active"
      ? "rw-panel-purpose rw-panel-guidance"
      : "rw-panel-purpose");
    positionPanel();
    updateListContinuation();
    updatePrimaryStates();
    positionPanel();
    updateMaskOverlay();
  }

  async function setActiveTool(toolId) {
    if (activeTool === "screen-masking") {
      maskActive = false;
      updateMaskOverlay();
    }
    activeTool = toolId;
    activeResult = "";
    activeOriginal = "";
    panelMode = "closed";
    await chrome.storage.local.set({ activeTool });
    render();
    shadow.querySelector(".rw-launcher").focus();
    showNotice(`${currentTool()?.label || "Tool"} selected. Open the floating button for its controls.`);
  }

  async function deactivateTool() {
    maskActive = false;
    updateMaskOverlay();
    activeTool = null;
    activeResult = "";
    activeOriginal = "";
    panelMode = "closed";
    await chrome.storage.local.remove("activeTool");
    render();
    shadow.querySelector(".rw-launcher").focus();
    showNotice("Tool deactivated. Open the floating button to choose another.");
  }

  function updateSpeechStatus(message) {
    const status = shadow?.querySelector(".rw-reading-status");
    if (status) status.textContent = message;
    showNotice(message);
  }

  async function startPageReading(text, speechSpeed, speechVoice = "", onStatus = null) {
    if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
      showNotice("Read aloud is not available in this browser.");
      onStatus?.("Read aloud is not available in this browser.", true);
      return false;
    }
    cancelPageReading();
    const generation = speechGeneration;
    // Cursor reading must continue to the article's end, not silently stop at
    // the short capture limit used by default/selection tools. Speech itself
    // is still sent as bounded fluent phrases, never one huge utterance.
    lastSpokenText = readingPlan.source === "cursor" && readingPlan.text === text
      ? text : text.slice(0, 12000);
    const spokenText = lastSpokenText;
    const words = readingPlan.text === spokenText ? readingPlan.words : [];
    const bookmark = { plan: { ...readingPlan, text: spokenText, words }, offset: 0,
      intent: readingIntent, url: location.href };
    readingBookmark = bookmark;
    const nativeSelection = window.getSelection?.();
    if (nativeSelection?.rangeCount && !nativeSelection.isCollapsed
      && words.some(word => word.range
        && nativeSelection.getRangeAt(0).intersectsNode(word.range.startContainer))) {
      // Keep our source snapshot, but remove the browser's selection paint:
      // otherwise its blue background conceals yellow/blue speech highlights.
      rememberPageSelection();
      selectionSnapshotLocked = true;
      nativeSelection.removeAllRanges();
    }
    if (!document.getElementById("rw-speech-highlight-style")) {
      const style = document.createElement("style");
      style.id = "rw-speech-highlight-style";
      style.textContent = "::highlight(rw-spoken-paragraph) { background-color: #ffeb8a; color: #242424; } ::highlight(rw-spoken-word) { background-color: #174a8b; color: #ffffff; }";
      (document.head || document.documentElement).append(style);
    }
    let highlightFrom = -1, highlightTo = -1, highlightMode = "phrase";
    const paintHighlight = () => {
      if (generation !== speechGeneration) return;
      clearSpokenWord();
      const selected = words.filter(word => word.end > highlightFrom && word.start < highlightTo);
      const liveRects = word => word.getRects ? word.getRects()
        : word.range?.startContainer.isConnected ? [...word.range.getClientRects()] : word.rect ? [word.rect] : [];
      const anchor = selected.find(word => liveRects(word).length);
      if (!anchor) return; // Never move a missing Docs anchor to a similar word.
      let paragraphWords;
      if (anchor.paragraph) {
        paragraphWords = words.filter(word => word.paragraph === anchor.paragraph);
      } else {
        // Canvas-only Docs has no semantic paragraph nodes. Use the contiguous
        // visible text block, breaking at blank-line gaps, columns or pages.
        const index = words.indexOf(anchor);
        let from = index, to = index;
        const adjacent = (a, b) => {
          const x = liveRects(a)[0], y = liveRects(b)[0];
          if (!x || !y) return false;
          const height = Math.max(x.height, y.height);
          return Math.abs(y.top - x.top) <= height * 1.6
            && (Math.abs(y.top - x.top) > height / 2
              || Math.abs(y.left - x.left) < Math.max(100, height * 12));
        };
        while (from > 0 && adjacent(words[from - 1], words[from])) from--;
        while (to + 1 < words.length && adjacent(words[to], words[to + 1])) to++;
        paragraphWords = words.slice(from, to + 1);
      }
      const rangesFor = items => items.filter(word => word.range?.startContainer.isConnected
        && word.range.endContainer.isConnected).map(word => word.range);
      const nativeHighlights = CSS.highlights && typeof Highlight !== "undefined";
      if (nativeHighlights) {
        const paragraphs = rangesFor(paragraphWords);
        if (paragraphs.length) CSS.highlights.set("rw-spoken-paragraph", new Highlight(...paragraphs));
        const ranges = highlightMode === "word" ? rangesFor(selected) : [];
        if (ranges.length) {
          const currentWord = new Highlight(...ranges);
          currentWord.priority = 1;
          CSS.highlights.set("rw-spoken-word", currentWord);
        }
      }
      const paintRects = (items, isWord) => {
      for (const word of items) for (const rect of liveRects(word)) {
        if (rect.bottom <= 0 || rect.top >= innerHeight || !rect.width) continue;
        // DOM text gets opaque blue + white glyphs from the native highlight.
        // Canvas glyphs must stay visible: tint rather than cover their pixels.
        if (nativeHighlights && word.range && !isWord) continue;
        const mark = document.createElement("div");
        mark.className = isWord ? "rw-speaking-word" : "rw-speaking-paragraph";
        mark.setAttribute("data-highlight-mode", isWord ? "word" : "paragraph");
        mark.setAttribute("aria-hidden", "true");
        const background = isWord ? (nativeHighlights && word.range ? "transparent" : "#174a8b66") : "#ffeb8a66";
        mark.style.cssText = `position:fixed;pointer-events:none;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px;background:${background};${isWord ? "border-bottom:2px solid #174a8b;" : ""}border-radius:2px;z-index:${isWord ? 2 : 1};`;
        shadow?.append(mark);
      }
      };
      paintRects(paragraphWords, false);
      if (highlightMode === "word") paintRects(selected, true);
    };
    const highlight = (from, to, mode) => {
      highlightFrom = from; highlightTo = to; highlightMode = mode; paintHighlight();
    };
    const highlightWord = index => {
      const word = words.find(item => index >= item.start && index < item.end);
      if (word) highlight(word.start, word.end, "word");
      else { highlightFrom = -1; highlightTo = -1; clearSpokenWord(); }
    };
    refreshSpeechHighlight = paintHighlight;
    const voices = window.speechSynthesis.getVoices();
    const voice = voices.find((item) => item.voiceURI === speechVoice)
      || (!speechVoice ? voices.find(item => item.localService && item.default) : null);
    if (!voice && speechVoice) showNotice("Saved voice is unavailable here. Using the browser default.");
    const setStatus = (message) => {
      if (generation !== speechGeneration) return;
      updateSpeechStatus(message);
      if (typeof onStatus === "function") onStatus(message);
    };
    // Map the displayed multiplier once; retain existing saved preferences.
    const rate = Math.min(2, Math.max(0.5, Number(speechSpeed) || 1)) * 0.6;
    const tokens = [...spokenText.matchAll(/\S+/gu)].map(match => ({
      start: match.index, end: match.index + match[0].length,
      duration: (Math.max(180, match[0].length * 55 + 110) + (/[.!?。！？,;:]$/u.test(match[0]) ? 120 : 0)) / rate,
    }));
    // Bounded phrases preserve prosody and avoid long-utterance browser stalls.
    // Estimates bound phrase length only. Never guess the current spoken word.
    const units = [];
    let phrase = [];
    let duration = 0;
    const flush = () => {
      if (phrase.length) units.push(phrase);
      phrase = []; duration = 0;
    };
    for (const token of tokens) {
      if (phrase.length && (phrase.length >= 18 || token.end - phrase[0].start > 180 || duration + token.duration > 6200)) flush();
      phrase.push(token); duration += token.duration;
      if (phrase.length >= 3 && /[.!?。！？][”’"')\]]*$/u.test(spokenText.slice(token.start, token.end))) flush();
    }
    flush();
    let current = 0;
    let activeUtterance = null;
    if (window.speechSynthesis.paused) window.speechSynthesis.resume();
    const speakNext = () => {
      if (generation !== speechGeneration) return;
      if (current >= units.length) {
        if (readingBookmark === bookmark) readingBookmark = null;
        refreshSpeechHighlight = null; clearSpokenWord(); setStatus("Read aloud finished."); return;
      }
      const chunk = units[current];
      const start = chunk[0].start;
      const utterance = new SpeechSynthesisUtterance(spokenText.slice(start, chunk.at(-1).end));
      activeUtterance = utterance;
      let settled = false;
      let started = false;
      let nativeBoundary = -1;
      const live = () => generation === speechGeneration && activeUtterance === utterance && !settled;
      const settle = () => {
        if (!live()) return false;
        settled = true;
        activeUtterance = null;
        return true;
      };
      utterance.rate = rate;
      if (voice) utterance.voice = voice;
      utterance.onstart = () => {
        if (!live() || started) return;
        started = true;
        bookmark.offset = start;
        highlight(start, chunk.at(-1).end, "phrase");
        setStatus("Reading visible page text. Yellow paragraph; blue word when the voice provides word timing.");
      };
      utterance.onboundary = event => {
        if (!live() || (event.name && event.name !== "word") || !Number.isFinite(event.charIndex)
          || event.charIndex < 0 || event.charIndex >= utterance.text.length || event.charIndex < nativeBoundary) return;
        if (window.speechSynthesis.paused) return;
        nativeBoundary = event.charIndex;
        // Keep a verified word start; never invent progress with a timer.
        const position = start + event.charIndex;
        bookmark.offset = words.find(word => word.start <= position && word.end > position)?.start
          ?? tokens.find(token => token.start <= position && token.end > position)?.start ?? start;
        highlightWord(start + event.charIndex);
        setStatus("Reading visible page text. Following voice word timing.");
      };
      utterance.onpause = () => { if (live()) setStatus("Read aloud paused."); };
      utterance.onresume = () => { if (live()) setStatus("Read aloud resumed."); };
      utterance.onend = () => {
        if (!settle()) return;
        current += 1;
        speakNext();
      };
      utterance.onerror = (event) => {
        if (!settle()) return;
        refreshSpeechHighlight = null;
        clearSpokenWord();
        setStatus(event.error === "canceled" || event.error === "interrupted"
          ? "Read aloud stopped by the browser. Press Read again to restart."
          : "The browser could not finish reading this text. Try another voice.");
      };
      try { window.speechSynthesis.speak(utterance); }
      catch { utterance.onerror({ error: "synthesis-failed" }); }
    };
    speakNext();
    return true;
  }

  async function runActiveTool() {
    const tool = currentTool();
    if (!tool) return;
    if (tool.id === "screen-masking") {
      maskActive = !maskActive;
      updateMaskOverlay();
      showNotice(maskActive ? "Reading mask on. Page interaction remains available." : "Reading mask off.");
      render();
      return;
    }
    if (tool.id === "highlighters") {
      await saveHighlightSelection(true);
      return;
    }
    if (tool.id === "collect-highlights") {
      await saveHighlightSelection(false);
      return;
    }
    if (tool.id === "read-aloud") {
      const text = getArticleReadingText();
      if (!text) { showNotice("There is no readable text on this page."); return; }
      const { speechSpeed = 1, speechVoice = "" } = await chrome.storage.local.get(["speechSpeed", "speechVoice"]);
      await startPageReading(text, speechSpeed, speechVoice);
      return;
    }
    if (tool.id === "simplify" || tool.id === "key-sentences") {
      const text = getSelectedOrPageText();
      if (!text) { showNotice("There is no text to use on this page."); return; }
      activeOriginal = text;
      if (!window.ReadWriteWritingTools) {
        showNotice("Reload this webpage to update the local text tools.");
        return;
      }
      activeResult = tool.id === "simplify"
        ? window.ReadWriteWritingTools.simplify(text)
        : window.ReadWriteWritingTools.keySentences(text).map((item) => `${item.sentence}\n${item.reason}`).join("\n\n");
      render();
      return;
    }
    if (tool.id === "vocabulary") {
      const selection = window.getSelection()?.toString().trim() || lastSelection;
      const response = await chrome.runtime.sendMessage({
        type: "SAVE_WORD",
        text: selection,
        source: document.title || location.hostname,
      });
      showNotice(response?.ok
        ? response.alreadySaved ? "That word is already saved." : "Word added to Saved Words."
        : response?.message || "Select a word or phrase on the page first.");
      return;
    }
    if (tool.id === "dictionary") {
      const response = await chrome.runtime.sendMessage({ type: "OPEN_TOOL", tool: "dictionary" });
      if (!response?.ok) showNotice(response?.message || "Could not open the dictionary.");
      return;
    }
    const toolRoutes = {
      "passage-notes": { type: "OPEN_TOOL", tool: "explain" },
      "study-notes": { type: "OPEN_TOOL", tool: "study-notes" },
      "speech-input": { type: "OPEN_TOOL", tool: "speech-input" },
      "word-prediction": { type: "OPEN_TOOL", tool: "word-prediction" },
      "check-it": { type: "OPEN_TOOL", tool: "check-it" },
      "highlights-library": { type: "OPEN_TOOL", tool: "highlights-library" },
      help: { type: "OPEN_TOOL", tool: "help" },
      "saved-words": { type: "OPEN_DASHBOARD", page: "saved-words" },
      dashboard: { type: "OPEN_DASHBOARD", page: "home" },
      settings: { type: "OPEN_DASHBOARD", page: "settings" },
    };
    const route = toolRoutes[tool.id];
    if (route) {
      const response = await chrome.runtime.sendMessage(route);
      if (!response?.ok) showNotice(response?.message || "Could not open that dashboard page.");
    }
  }

  function handleListNavigation(event) {
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target.closest("input, textarea, select, [contenteditable]:not([contenteditable=false])")) return;
    const isArrow = ["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key);
    const isLetter = event.key.length === 1 && /\p{L}/u.test(event.key);
    if (!isArrow && !isLetter) {
      listSearch = { text: "", time: 0, choice: null };
      return;
    }

    const current = event.target.closest(".rw-primary-tool, .rw-category, .rw-tool");
    const list = current?.closest(".rw-primary-tools, .rw-category-list, .rw-tool-list");
    if (!list) return;

    const choiceSelector = current.matches(".rw-primary-tool")
      ? ".rw-primary-tool"
      : current.matches(".rw-category") ? ".rw-category" : ".rw-tool";
    const choices = [...list.querySelectorAll(choiceSelector)]
      .filter((choice) => !choice.disabled);
    const currentIndex = choices.indexOf(current);
    if (currentIndex === -1 || choices.length === 0) return;

    if (isLetter) {
      const now = performance.now();
      const letter = event.key.toLocaleLowerCase();
      const previous = listSearch.choice === current && now - listSearch.time < 700
        ? listSearch.text : "";
      const text = previous + letter;
      // Repeated letters cycle; different letters refine the current prefix.
      const prefix = [...text].every((character) => character === letter) ? letter : text;
      const start = prefix.length === 1 ? 1 : 0;
      let match = null;
      for (let offset = start; offset < choices.length + start; offset += 1) {
        const choice = choices[(currentIndex + offset) % choices.length];
        const label = choice.querySelector(".rw-copy strong")?.textContent || "";
        if (label.trim().toLocaleLowerCase().startsWith(prefix)) {
          match = choice;
          break;
        }
      }
      listSearch = { text: prefix, time: now, choice: match || current };
      event.preventDefault();
      match?.focus();
      return;
    }

    listSearch = { text: "", time: 0, choice: null };
    let nextIndex = currentIndex;
    if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = choices.length - 1;
    else if (event.key === "ArrowUp") nextIndex = Math.max(0, currentIndex - 1);
    else if (event.key === "ArrowDown") nextIndex = Math.min(choices.length - 1, currentIndex + 1);

    event.preventDefault();
    choices[nextIndex].focus();
  }

  function handlePanelClick(event) {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const { action, id } = button.dataset;
    if (action === "close") {
      if (floatingTools?.active === "read-aloud") floatingTools.stopReading();
      panelMode = "closed";
      render();
      shadow.querySelector(".rw-launcher").focus();
    } else if (action === "back") {
      const returnCategory = panelMode === "category" ? selectedCategory : null;
      panelMode = "categories";
      render();
      (shadow.querySelector(`.rw-panel [data-action="category"][data-id="${returnCategory}"]`)
        || shadow.querySelector(".rw-panel [data-action=category]")
        || shadow.querySelector(".rw-panel [data-action=primary-tool]"))?.focus();
    } else if (action === "categories") {
      panelMode = "categories";
      render();
      (shadow.querySelector(".rw-panel [data-action=category]")
        || shadow.querySelector(".rw-panel [data-action=primary-tool]"))?.focus();
    } else if (action === "category") {
      selectedCategory = id;
      panelMode = "category";
      render();
      shadow.querySelector(".rw-panel .rw-tool:not(:disabled)")?.focus();
    } else if (action === "primary-tool") {
      const capturedSelection = getActionSelection(button);
      activeTool = null;
      maskActive = false;
      updateMaskOverlay();
      chrome.storage.local.remove("activeTool").catch(() => showNotice("Could not update the saved tool preference."));
      panelMode = "closed";
      render();
      floatingTools?.activate(id, { userInitiated: event.isTrusted === true, capturedSelection });
      shadow.querySelector(".rw-launcher").focus();
    } else if (action === "select-tool") {
      setActiveTool(id);
    } else if (action === "deactivate") {
      deactivateTool();
    } else if (action === "run-tool") {
      runActiveTool();
    } else if (action === "stop-reading") {
      cancelPageReading();
      updateSpeechStatus("Read aloud stopped.");
    } else if (action === "pause-reading") {
      window.speechSynthesis?.pause();
      updateSpeechStatus("Read aloud paused.");
    } else if (action === "resume-reading") {
      window.speechSynthesis?.resume();
      updateSpeechStatus("Read aloud resumed.");
    } else if (action === "restart-reading") {
      if (lastSpokenText) {
        chrome.storage.local.get(["speechSpeed", "speechVoice"]).then(({ speechSpeed = 1, speechVoice = "" }) => {
          startPageReading(lastSpokenText, speechSpeed, speechVoice);
        });
      } else {
        runActiveTool();
      }
    } else if (action === "copy-result") {
      if (!navigator.clipboard?.writeText) {
        showNotice("Clipboard access is unavailable.");
      } else {
        navigator.clipboard.writeText(activeResult).then(
          () => showNotice("Result copied."),
          () => showNotice("Clipboard access is unavailable."),
        );
      }
    }
  }

  async function buildToolbar() {
    const {
      activeTool: savedTool,
      launcherPosition: savedPosition,
      maskSettings: savedMaskSettings,
      selectedHighlightColor: savedHighlightColor,
    } = await chrome.storage.local.get(["activeTool", "launcherPosition", "maskSettings", "selectedHighlightColor"]);
    activeTool = availableTools.has(savedTool) ? savedTool : null;
    selectedHighlightColor = ["yellow", "blue", "pink", "green"].includes(savedHighlightColor)
      ? savedHighlightColor
      : "yellow";
    maskSettings = {
      position: Number.isFinite(savedMaskSettings?.position)
        ? Math.min(1, Math.max(0, savedMaskSettings.position))
        : 0.48,
      height: Number.isFinite(savedMaskSettings?.height)
        ? Math.min(160, Math.max(36, savedMaskSettings.height))
        : 64,
      shade: ["charcoal", "lavender", "blue"].includes(savedMaskSettings?.shade) ? savedMaskSettings.shade : "charcoal",
      opacity: Number.isFinite(savedMaskSettings?.opacity)
        ? Math.min(0.65, Math.max(0.1, savedMaskSettings.opacity))
        : 0.34,
    };
    preferredLauncherPosition = savedPosition && Number.isFinite(savedPosition.left) && Number.isFinite(savedPosition.top)
      ? { left: savedPosition.left, top: savedPosition.top }
      : clampPosition(window.innerWidth - 68, Math.round(window.innerHeight * 0.56));
    launcherPosition = clampPosition(preferredLauncherPosition.left, preferredLauncherPosition.top);
    const { speechSpeed = 1, speechVoice = "" } = await chrome.storage.local.get(["speechSpeed", "speechVoice"]);
    window.__rwSpeechSpeed = Math.min(2, Math.max(0.5, Number(speechSpeed) || 1));
    window.__rwSpeechVoice = speechVoice;

    launcherHost = document.createElement("div");
    launcherHost.id = "rw-reimagined-floating-toolbar";
    launcherHost.hidden = true;
    launcherHost.setAttribute("aria-label", "Read&Write floating toolbar");
    launcherHost.style.cssText = "all: initial; position: fixed; inset: 0; z-index: 2147483646; pointer-events: none;";
    shadow = launcherHost.attachShadow({ mode: "open" });
    shadow.addEventListener("focusin", keepFocusedControlVisible);
    shadow.innerHTML = `
      <style>
        :host { all: initial; position: fixed; inset: 0; z-index: 2147483646; pointer-events: none; color: #2d2935; font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
        :host([hidden]) { display: none !important; }
        * { box-sizing: border-box; }
        button, textarea { font: inherit; }
        .rw-launcher { position: fixed; left: var(--rw-left); top: var(--rw-top); display: grid; place-items: center; width: 48px; height: 48px; padding: 0; border: 1px solid #d9d0ea; border-radius: 17px; background: #f0ecfa; color: #51436f; box-shadow: 0 5px 20px rgba(39, 30, 55, .18); cursor: grab; pointer-events: auto; transition: transform .16s ease, box-shadow .16s ease; user-select: none; touch-action: none; }
        .rw-launcher:hover { transform: translateY(-2px); box-shadow: 0 9px 24px rgba(39, 30, 55, .22); }
        .rw-launcher:active { cursor: grabbing; }
        .rw-launcher-icon { font-size: 14px; font-weight: 800; letter-spacing: -.08em; }
        .rw-launcher:focus-visible, button:focus-visible, textarea:focus-visible, select:focus-visible, input:focus-visible, summary:focus-visible { outline: 3px solid #76619e; outline-offset: 3px; }
        .rw-mask-band { position: fixed; top: 48%; left: 0; width: 100vw; height: 64px; border-top: 2px solid rgba(81, 67, 111, .5); border-bottom: 2px solid rgba(81, 67, 111, .5); box-shadow: 0 0 0 9999px var(--rw-mask-shade, rgba(38, 32, 49, .34)); pointer-events: none; }
        .rw-mask-band[hidden] { display: none; }
        .rw-panel { position: fixed; display: flex; flex-direction: column; max-height: 90vh; overflow: hidden; padding: 12px; border: 1px solid #e4dfeb; border-radius: 17px; background: #fffefa; box-shadow: 0 16px 50px rgba(31, 24, 41, .22); pointer-events: auto; font-family: ui-sans-serif, system-ui, sans-serif; }
        .rw-panel[hidden] { display: none; }
        .rw-panel-header { display: flex; flex: 0 0 auto; align-items: center; gap: 8px; min-height: 38px; padding: 0 2px 10px; border-bottom: 1px solid #eeeaf1; }
        .rw-title-group { display: flex; flex: 1; min-width: 0; flex-direction: column; gap: 3px; }
        .rw-title-group strong { color: #342d40; font-size: 13px; letter-spacing: -.02em; }
        .rw-title-group span { color: #77717e; font-size: 10px; line-height: 1.4; }
        .rw-panel.rw-compact .rw-title-group span { display: none; }
        .rw-panel.rw-compact .rw-tool .rw-copy small { display: none; }
        .rw-close, .rw-back { display: grid; place-items: center; flex: 0 0 28px; width: 28px; height: 28px; padding: 0; border: 1px solid #e9e5ed; border-radius: 9px; background: white; color: #5c5367; font-size: 18px; cursor: pointer; }
        .rw-back { flex:0 0 auto; width:auto; padding:0 7px; font-size:12px; }
        .rw-list-wrap { display: flex; flex: 1 1 auto; min-height: 0; flex-direction: column; }
        .rw-category-list, .rw-tool-list { display: grid; grid-template-columns: minmax(0, 1fr); flex: 1 1 auto; gap: 7px; min-height: 0; overflow-y: auto; overflow-x: hidden; padding-top: 10px; overscroll-behavior: contain; }
        .rw-list-continuation { flex: 0 0 auto; margin: 0; padding: 4px 0 0; color: #655a76; font-size: 9px; line-height: 14px; text-align: center; }
        .rw-list-continuation[hidden] { display: none; }
        .rw-category, .rw-tool { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 58px; padding: 9px; border: 1px solid #ece8ef; border-radius: 12px; background: white; color: #2d2935; text-align: left; cursor: pointer; }
        .rw-primary-tools { display:grid; grid-template-columns:minmax(0,1fr); min-width:0; gap:6px; padding-top:10px; }
        .rw-primary-tool { display:flex; align-items:center; gap:9px; width:100%; min-height:51px; padding:7px 9px; border:1px solid #e6e0ed; border-radius:11px; background:#fff; color:#342d40; text-align:left; cursor:pointer; }
        .rw-primary-tool:hover { border-color:#c8bce3; background:#fbf9ff; }
        .rw-primary-tool .rw-tool-icon { flex-basis:30px; width:30px; height:30px; }
        .rw-primary-tool .rw-tool-icon svg { width:19px; height:19px; }
        .rw-primary-tool .rw-copy { gap:2px; }
        .rw-primary-tool .rw-copy strong { font-size:11px; }
        .rw-primary-tool .rw-copy small { font-size:9px; }
        .rw-primary-tool .rw-state { max-width:66px; white-space:normal; overflow-wrap:anywhere; flex-shrink:0; }
        .rw-copy strong, .rw-copy small { overflow-wrap:anywhere; }
        @media (max-height:260px) {
          .rw-panel { padding:8px; }
          .rw-panel-header { min-height:30px; padding-bottom:6px; }
          .rw-title-group span { display:none; }
          .rw-category, .rw-tool { min-height:48px; padding:6px; }
        }
        .rw-secondary-label { margin:12px 0 -4px; color:#756d80; font-size:9px; font-weight:750; letter-spacing:.09em; text-transform:uppercase; }
        .rw-category:hover, .rw-tool:not(:disabled):hover { border-color: #c8bce3; background: #fbf9ff; }
        .rw-category-icon, .rw-tool-icon { display: grid; place-items: center; flex: 0 0 32px; width: 32px; height: 32px; border-radius: 10px; background: #f0ecfa; color: #51436f; font-size: 11px; font-weight: 800; }
        .rw-category-icon svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
        .rw-copy { display: flex; flex: 1; min-width: 0; flex-direction: column; gap: 4px; }
        .rw-copy strong { color: #342d40; font-size: 11px; font-weight: 700; }
        .rw-copy small { color: #77717e; font-size: 9px; line-height: 1.4; }
        .rw-arrow { color: #827697; font-size: 19px; }
        .rw-tool { align-items: flex-start; min-height: 62px; }
        .rw-tool:disabled { cursor: not-allowed; background: #faf9fb; opacity: .72; }
        .rw-state { flex: 0 0 auto; padding: 4px 6px; border-radius: 7px; background: #edf3ed; color: #536e56; font-size: 8px; font-weight: 700; white-space: nowrap; }
        .rw-state.is-planned { background: #f3f0f5; color: #746e79; }
        .rw-active-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding-top: 10px; overscroll-behavior: contain; }
        .rw-guidance { margin: 0 0 12px; color: #696271; font-size: 11px; line-height: 1.6; }
        .rw-primary, .rw-secondary, .rw-text-button { min-height: 36px; padding: 0 11px; border-radius: 9px; font-size: 10px; font-weight: 700; cursor: pointer; }
        .rw-primary { width: 100%; border: 1px solid #51436f; background: #51436f; color: white; }
        .rw-primary:hover { background: #403457; }
        .rw-secondary { border: 1px solid #e4ddec; background: white; color: #51436f; }
        .rw-secondary:hover { background: #f8f5fd; }
        .rw-text-button { border: 0; background: transparent; color: #8a4b48; }
        .rw-active-body > .rw-secondary { width: 100%; margin-top: 8px; }
        .rw-active-footer { position: sticky; bottom: -1px; z-index: 1; display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 12px; padding: 9px 0 1px; border-top: 1px solid #eeeaf1; background: #fffefa; }
        .rw-reading-status { margin: 8px 0; color: #6b6374; font-size: 10px; line-height: 1.5; }
        .rw-speech-controls { display: flex; flex-wrap: wrap; gap: 5px; }
        .rw-speech-controls .rw-secondary, .rw-speech-controls .rw-text-button { min-height: 30px; padding: 0 8px; }
        .rw-result-wrap { margin-top: 12px; }
        .rw-result-wrap label { display: block; margin-bottom: 6px; color: #51436f; font-size: 10px; font-weight: 700; }
        .rw-result-wrap textarea { display: block; width: 100%; min-height: 75px; max-height: 170px; padding: 9px; border: 1px solid #e6e1eb; border-radius: 9px; color: #443d4e; background: white; font-size: 10px; line-height: 1.5; resize: vertical; }
        .rw-original { margin-top: 8px; color: #6c6574; font-size: 10px; }
        .rw-original p { max-height: 110px; overflow: auto; white-space: pre-wrap; line-height: 1.5; }
        .rw-copy-result { margin-top: 8px; min-height: 30px; }
        .rw-mask-controls { display: grid; gap: 9px; margin-top: 10px; }
        .rw-mask-controls label { display: grid; gap: 5px; color: #625a6c; font-size: 10px; font-weight: 650; }
        .rw-mask-controls input { width: 100%; accent-color: #51436f; }
        .rw-mask-controls select { min-height: 32px; padding: 0 8px; border: 1px solid #e4ddec; border-radius: 8px; color: #443d4e; background: white; font: inherit; }
        .rw-highlight-color { display: grid; gap: 5px; margin-top: 9px; color: #625a6c; font-size: 10px; font-weight: 650; }
        .rw-highlight-color select { min-height: 32px; padding: 0 8px; border: 1px solid #e4ddec; border-radius: 8px; color: #443d4e; background: white; font: inherit; }
        .rw-footnote { margin: 5px 0 0; color: #817b86; font-size: 9px; line-height: 1.4; }
        .rw-notice { position: fixed; right: 18px; bottom: 18px; max-width: min(320px, calc(100vw - 36px)); padding: 11px 14px; border: 1px solid rgba(255,255,255,.12); border-radius: 11px; background: #342b46; color: white; box-shadow: 0 8px 28px rgba(27, 20, 40, .22); font-size: 11px; line-height: 1.45; pointer-events: none; }
        .rw-notice[hidden] { display: none; }
        @media (forced-colors: active) {
          /* System colors follow the user's palette. Inset rings survive the
             panel/list overflow clips, including controls at a viewport edge.
             Important also covers the workspace styles appended to this root. */
          button:focus-visible, textarea:focus-visible, select:focus-visible, input:focus-visible, summary:focus-visible {
            outline: 3px solid CanvasText !important;
            outline-offset: -3px !important;
          }
        }
        @media (prefers-reduced-motion: reduce) { *, *::before, *::after { transition-duration: .01ms !important; } }
      </style>
      <div class="rw-mask-band" hidden aria-hidden="true"></div>
      <button class="rw-launcher" type="button" aria-expanded="false" aria-controls="rw-toolbar-panel" aria-haspopup="dialog" aria-label="Open Read&Write toolbar" title="Open Read&Write toolbar">
        <span class="rw-launcher-icon" aria-hidden="true">rw</span>
      </button>
      <section class="rw-panel" id="rw-toolbar-panel" role="dialog" aria-labelledby="rw-panel-title" aria-describedby="rw-panel-purpose" hidden></section>
      <div class="rw-notice" role="status" aria-live="polite" hidden></div>`;

    document.documentElement.append(launcherHost);
    // Keep the chooser and launcher clickable above an already-open workspace.
    // Otherwise a visible tool button can receive clicks in the panel below it.
    shadow.querySelector(".rw-launcher").style.zIndex = "8";
    shadow.querySelector(".rw-panel").style.zIndex = "7";
    if (window.ReadWriteFloatingTools?.create) {
      floatingTools = window.ReadWriteFloatingTools.create({
        root: shadow,
        getSelectionText: getSelectedOrPageTextSelection,
        getSelectionForAction: getActionSelection,
        getSelectionVersion: () => selectionRevision,
        getReadingVersion: () => readingIntent,
        applyHighlight: color => saveHighlightSelection(true, color),
        getPageText: getArticleReadingText,
        isDocumentEditor: isGoogleDocumentEditor,
        cancelReading: cancelPageReading,
        discardSelectedReading,
        startReading: (text, speed, voice, onStatus) => startPageReading(text, speed, voice, onStatus),
        onStateChange: updatePrimaryStates,
        onBack: (toolId) => {
          launcherHost.hidden = false;
          panelMode = "categories";
          render();
          shadow.querySelector(`.rw-panel [data-action="primary-tool"][data-id="${toolId}"]`)?.focus();
        },
      });
    }
    positionHost();
    updateMaskOverlay();
    shadow.querySelector(".rw-launcher").addEventListener("click", (event) => {
      if (suppressNextClick) {
        suppressNextClick = false;
        if (event.isTrusted && event.detail > 0) return;
      }
      if (panelMode !== "closed") panelMode = "closed";
      else panelMode = activeTool ? "active" : "categories";
      render();
      if (panelMode !== "closed") {
        const firstControl = panelMode === "categories"
          ? shadow.querySelector(".rw-panel [data-action=primary-tool]")
          : shadow.querySelector(".rw-panel [data-action]");
        firstControl?.focus();
      }
    });
    const panel = shadow.querySelector(".rw-panel");
    panel.addEventListener("click", handlePanelClick);
    panel.addEventListener("scroll", updateListContinuation, true);
    shadow.addEventListener("input", handleMaskSetting);
    shadow.addEventListener("change", handleMaskSetting);
    shadow.addEventListener("change", handleHighlightSetting);
    shadow.addEventListener("focusin", (event) => {
      if (event.target !== listSearch.choice) listSearch = { text: "", time: 0, choice: null };
    });
    shadow.addEventListener("focusout", (event) => {
      if (!shadow.contains(event.relatedTarget)) listSearch = { text: "", time: 0, choice: null };
    });
    shadow.addEventListener("keydown", (event) => {
      handleListNavigation(event);
      if (event.key !== "Escape" || panelMode === "closed") return;
      if (floatingTools?.active === "read-aloud") floatingTools.stopReading();
      panelMode = "closed";
      render();
      shadow.querySelector(".rw-launcher").focus();
    });
    const launcher = shadow.querySelector(".rw-launcher");
    launcher.setAttribute("aria-description", "Drag to reposition. Use Alt and arrow keys to move.");
    launcher.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || dragStart) return;
      dragStart = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, left: launcherPosition.left, top: launcherPosition.top, moved: false };
      launcher.setPointerCapture(event.pointerId);
    });
    launcher.addEventListener("pointermove", (event) => {
      if (!dragStart || event.pointerId !== dragStart.pointerId) return;
      const dx = event.clientX - dragStart.x;
      const dy = event.clientY - dragStart.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) dragStart.moved = true;
      if (!dragStart.moved) return;
      preferredLauncherPosition = clampPosition(dragStart.left + dx, dragStart.top + dy);
      positionHost();
    });
    const finishLauncherDrag = (event) => {
      if (!dragStart || event.pointerId !== dragStart.pointerId) return;
      const { moved } = dragStart;
      dragStart = null;
      if (moved) {
        suppressNextClick = true;
        window.setTimeout(() => { suppressNextClick = false; }, 0);
        savePosition();
      }
    };
    launcher.addEventListener("pointerup", finishLauncherDrag);
    launcher.addEventListener("pointercancel", finishLauncherDrag);
    launcher.addEventListener("lostpointercapture", finishLauncherDrag);
    launcher.addEventListener("keydown", (event) => {
      if (!event.altKey || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      const delta = 12;
      const dx = event.key === "ArrowLeft" ? -delta : event.key === "ArrowRight" ? delta : 0;
      const dy = event.key === "ArrowUp" ? -delta : event.key === "ArrowDown" ? delta : 0;
      preferredLauncherPosition = clampPosition(launcherPosition.left + dx, launcherPosition.top + dy);
      positionHost();
      savePosition();
    });
    window.addEventListener("resize", () => {
      positionHost();
      updateMaskOverlay();
      updateListContinuation();
    });
    window.visualViewport?.addEventListener("resize", () => {
      positionHost();
      updateListContinuation();
    });
    window.visualViewport?.addEventListener("scroll", () => {
      positionHost();
      updateListContinuation();
    });
    rememberPageSelection();
    document.addEventListener("selectionchange", rememberPageSelection);
    document.addEventListener("pointerup", rememberPageSelection, true);
    const captureAfterSelection = () => {
      requestAnimationFrame(rememberPageSelection);
      window.setTimeout(rememberPageSelection, 100);
    };
    document.addEventListener("pointerup", captureAfterSelection, true);
    document.addEventListener("keyup", captureAfterSelection, true);
    document.addEventListener("keyup", rememberPageSelection, true);
    document.addEventListener("pointerdown", (event) => {
      if (event.composedPath().includes(launcherHost)) {
        rememberPageSelection();
        selectionSnapshotLocked = true;
        const actionButton = event.composedPath().find(node => node instanceof Element
          && node.matches('[data-action="primary-tool"], [data-ws="lookup"], [data-ws="highlight-color"]'));
        if (actionButton) selectionAtPointerDown.set(actionButton, getSelectedOrPageTextSelection());
        // Keep a real mouse click on a tool from collapsing the page's word
        // selection or moving its editing caret before activation can use it.
        if (event.button === 0 && event.composedPath().some(node =>
          node instanceof Element && node.matches(".rw-launcher, [data-action='primary-tool'], [data-ws='lookup'], [data-ws='highlight-color']"))) event.preventDefault();
      } else {
        discardSelectedReading();
        readingSelectionSuppressed = false;
        readingIntent += 1;
        selectionSnapshotLocked = false;
        selectionRevision += 1;
        lastSelection = "";
        selectedRange = null;
        lastDocsSelectedWords = [];
        readingCaretRange = null;
        readingInput = null;
        docsReadingCaret = null;
      }
    }, true);
    document.addEventListener("keydown", event => {
      if (!event.composedPath().includes(launcherHost)) {
        discardSelectedReading();
        readingSelectionSuppressed = false;
        readingIntent += 1;
        selectionSnapshotLocked = false;
      }
    }, true);
    document.addEventListener("click", async event => {
      if (event.button !== 0 || event.detail > 1 || highlightClickBusy
        || event.composedPath().includes(launcherHost)
        || !floatingTools?.highlightOpen || isGoogleDocumentEditor()
        || window.getSelection()?.toString().trim()) return;
      // CSS Custom Highlights are not DOM elements. Hit-test the actual saved
      // text rectangles, not the containing paragraph or a viewport overlay.
      const matches = [...appliedHighlightRanges].filter(([, item]) =>
        item.range.startContainer.isConnected && [...item.range.getClientRects()].some(rect =>
          event.clientX >= rect.left && event.clientX <= rect.right
          && event.clientY >= rect.top && event.clientY <= rect.bottom));
      if (!matches.length) return;
      highlightClickBusy = true;
      highlightRestoreVersion += 1;
      try {
        for (const [id] of matches) {
          const response = await chrome.runtime.sendMessage({ type: "REMOVE_HIGHLIGHT", id });
          if (!response?.ok) throw new Error("highlight removal");
          discardSelectedReading();
          removePageHighlight(id);
        }
        showNotice("Highlight removed.");
      } catch { showNotice("Could not remove this highlight. Please try again."); }
      finally { highlightClickBusy = false; }
    }, true);
    document.addEventListener("focusin", event => {
      selectionSnapshotLocked = event.composedPath().includes(launcherHost);
    }, true);
    const refreshMarker = () => {
      if ((!refreshSpeechHighlight && !docsHighlights.size) || speechHighlightFrame !== null) return;
      speechHighlightFrame = requestAnimationFrame(() => {
        speechHighlightFrame = null;
        if (docsHighlights.size) paintDocsHighlights();
        refreshSpeechHighlight?.();
      });
    };
    document.addEventListener("scroll", refreshMarker, true);
    window.addEventListener("resize", refreshMarker);
    window.visualViewport?.addEventListener("resize", refreshMarker);
    if (isGoogleDocumentEditor()) {
      // Selection events in Docs' same-origin typing iframe do not bubble to
      // the page. Remember them there as well, before toolbar focus clears them.
      const observedDocuments = new WeakSet();
      const observedFrames = new WeakSet();
      const bindSelectionFrames = () => {
        for (const frame of document.querySelectorAll(".docs-texteventtarget-iframe, .kix-texteventtarget-iframe")) {
          if (!observedFrames.has(frame)) {
            observedFrames.add(frame);
            // A loaded/reloaded iframe has a new Document and new listeners.
            frame.addEventListener("load", bindSelectionFrames);
          }
          try {
            const doc = frame.contentDocument;
            if (!doc || observedDocuments.has(doc)) continue;
            observedDocuments.add(doc);
            doc.addEventListener("selectionchange", () => {
              // Unlike page selection paint, we do not clear Docs' iframe
              // selection ourselves. Its disappearance is a real deselection,
              // even while the toolbar owns focus.
              if (!doc.getSelection()?.toString().trim() && !getDocsSelectedText()) discardSelectedReading();
              rememberPageSelection();
            });
            // Pointer/keyboard events in Docs' editing iframe never bubble to
            // the outer page. They must unlock the next real source selection.
            doc.addEventListener("pointerdown", () => {
              discardSelectedReading();
              readingSelectionSuppressed = false;
              readingIntent += 1;
              selectionSnapshotLocked = false;
              lastSelection = "";
              lastDocsSelectedWords = [];
              docsReadingCaret = null;
            }, true);
            doc.addEventListener("keydown", () => {
              discardSelectedReading();
              readingSelectionSuppressed = false;
              readingIntent += 1;
              selectionSnapshotLocked = false;
            }, true);
            doc.addEventListener("pointerup", captureAfterSelection);
            doc.addEventListener("keyup", captureAfterSelection);
          } catch { /* Cross-origin frames are not inspected. */ }
        }
      };
      bindSelectionFrames();
      // Docs selection changes happen in its canvas/iframe, not necessarily in
      // the outer document's Selection API. Cache them before toolbar focus.
      const selectionObserver = new MutationObserver(records => {
        bindSelectionFrames();
        // Ignore our own marker mutations; Docs tile redraws can detach anchors.
        if (records.some(record => !launcherHost.contains(record.target))) refreshMarker();
        const selectionChanged = records.some(record => {
          const target = record.target instanceof Element ? record.target : record.target.parentElement;
          return target?.closest(".kix-selection-overlay, .kix-canvas-tile-selection")
            || [...record.addedNodes, ...record.removedNodes].some(node => node instanceof Element
              && (node.matches(".kix-selection-overlay, .kix-canvas-tile-selection") || node.querySelector(".kix-selection-overlay, .kix-canvas-tile-selection")));
        });
        if (selectionChanged) {
          if (!getDocsSelectedText()) discardSelectedReading();
          rememberPageSelection();
        }
      });
      selectionObserver.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["style", "class", "x", "y", "width", "height", "transform", "aria-label", "data-font-css"] });
    }
    watchForPageContentChanges();
    await restorePageHighlights();
    render();
    readyResolve();
  }

  async function handleRuntimeMessage(message, sendResponse) {
    await ready;
    if (message?.type === "PING") {
      sendResponse({ ok: true, version: window.__readWriteReimaginedVersion || "phase1" });
      return;
    }
    if (message?.type === "GET_CONTEXT") {
      sendResponse({
        selection: window.getSelection()?.toString().trim() || lastSelection,
        pageText: getPageText(),
      });
      return;
    }
    if (message?.type === "TOGGLE_LAUNCHER") {
      if (!launcherHost) {
        sendResponse({ ok: false, visible: false });
        return;
      }
      launcherHost.hidden = !launcherHost.hidden;
      if (launcherHost.hidden) {
        if (floatingTools) floatingTools.stopReading();
        else cancelPageReading();
      }
      panelMode = "closed";
      render();
      sendResponse({ ok: true, visible: !launcherHost.hidden });
      return;
    }
    if (message?.type === "READ_ALOUD") {
      const text = getArticleReadingText();
      if (!text) {
        showNotice("There is no readable text on this page.");
        sendResponse({ ok: false, message: "There is no readable text on this page." });
        return;
      }
      if (!("speechSynthesis" in window)) {
        showNotice("Read aloud is not available in this browser.");
        sendResponse({ ok: false, message: "Read aloud is not available in this browser." });
        return;
      }
      const started = await startPageReading(text, message.speechSpeed, message.speechVoice);
      sendResponse({
        ok: started,
        message: started ? "" : "Read aloud is not available in this browser.",
      });
      return;
    }
    if (message?.type === "STOP_READING") {
      if (floatingTools) floatingTools.stopReading();
      else cancelPageReading();
      updateSpeechStatus("Read aloud stopped.");
      sendResponse({ ok: true });
      return;
    }
    if (message?.type === "PAUSE_READING") {
      window.speechSynthesis?.pause();
      updateSpeechStatus("Read aloud paused.");
      sendResponse({ ok: true });
      return;
    }
    if (message?.type === "RESUME_READING") {
      window.speechSynthesis?.resume();
      updateSpeechStatus("Read aloud resumed.");
      sendResponse({ ok: true });
      return;
    }
    if (message?.type === "RESTART_READING") {
      if (!lastSpokenText) {
        sendResponse({ ok: false, message: "Start read aloud before restarting." });
        return;
      }
      const { speechSpeed = 1, speechVoice = "" } = await chrome.storage.local.get(["speechSpeed", "speechVoice"]);
      const started = await startPageReading(lastSpokenText, speechSpeed, speechVoice);
      sendResponse({ ok: started });
      return;
    }
    if (message?.type === "REMOVE_PAGE_HIGHLIGHT") {
      removePageHighlight(message.id);
      sendResponse({ ok: true });
      return;
    }
    if (message?.type === "RECOLOR_PAGE_HIGHLIGHT") {
      recolorPageHighlight(message.id, message.color);
      sendResponse({ ok: true });
      return;
    }
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    handleRuntimeMessage(message, sendResponse);
    return true;
  });

  buildToolbar().catch((error) => {
    window.__readWriteReimaginedLoaded = false;
    console.error("Read&Write toolbar could not be initialized.", error);
  });
})();
