(() => {
  function createFloatingTools({ root, getSelectionText, getSelectionForAction = () => getSelectionText(), getSelectionVersion = () => 0, getReadingVersion = getSelectionVersion, applyHighlight = async () => ({ ok: false, message: "Highlight is unavailable on this page." }), getPageText, startReading, isDocumentEditor = () => false, cancelReading = () => window.speechSynthesis?.cancel(), discardSelectedReading = () => false, onStateChange = () => {}, onBack = () => {} }) {
    const host = document.createElement("section");
    host.className = "rw-workspace";
    host.hidden = true;
    host.setAttribute("aria-label", "Active Read and Write workspace");
    root.append(host);
    const dock = document.createElement("div");
    dock.className = "rw-workspace-dock";
    dock.hidden = true;
    dock.setAttribute("aria-label", "Active tool controls");
    root.append(dock);

    const style = document.createElement("style");
    style.textContent = `
      .rw-workspace { position:fixed; right:16px; bottom:16px; z-index:4; width:min(360px,calc(100vw - 24px)); max-height:min(76vh,620px); overflow:auto; padding:16px; border:1px solid #ded6eb; border-radius:18px; background:#fcfaff; color:#342d40; box-shadow:0 16px 46px rgba(43,34,58,.24); pointer-events:auto; font:12px/1.5 ui-sans-serif,system-ui,sans-serif; }
      .rw-workspace[hidden] { display:none; }
      .rw-workspace-dock { position:fixed; left:12px; bottom:12px; max-width:calc(100vw - 24px); display:flex; flex-wrap:wrap; gap:5px; padding:7px; border:1px solid #ded6eb; border-radius:12px; background:#fcfaff; box-shadow:0 5px 20px #2b223a22; pointer-events:auto; z-index:6; font:11px/1.5 system-ui,sans-serif; }
      .rw-workspace-dock[hidden] { display:none; }
      .rw-workspace-dock button { min-height:32px; padding:4px 9px; border:1px solid #ded6eb; border-radius:7px; color:#51436f; background:#fff; cursor:pointer; }
      .rw-workspace-dock button:focus-visible { outline:3px solid #76619e; outline-offset:2px; }
      .rw-ws-head { display:flex; align-items:flex-start; gap:10px; padding-bottom:11px; border-bottom:1px solid #e9e3f0; }
      .rw-ws-head > div { flex:1; min-width:0; }
      .rw-ws-head h2 { margin:0; color:#403653; font-size:15px; letter-spacing:-.025em; }
      .rw-ws-head p { margin:3px 0 0; color:#71697b; font-size:11px; }
      .rw-ws-close { width:30px; height:30px; border:1px solid #e2dbea; border-radius:9px; background:#fff; color:#584b6f; cursor:pointer; font-size:17px; }
      .rw-ws-back { min-height:30px; margin:0 0 9px; padding:0 7px; border:1px solid #e2dbea; border-radius:9px; background:#fff; color:#584b6f; cursor:pointer; font:inherit; }
      .rw-ws-back:focus-visible { outline:3px solid #76619e; outline-offset:2px; }
      .rw-ws-content { padding-top:12px; }
      .rw-ws-content label { display:grid; gap:5px; margin:10px 0 5px; color:#51436f; font-size:11px; font-weight:700; }
      .rw-ws-content input, .rw-ws-content textarea, .rw-ws-content select { width:100%; min-height:36px; padding:9px 10px; border:1px solid #ddd6e6; border-radius:9px; background:#fff; color:#342d40; font:inherit; }
      .rw-ws-content textarea { min-height:120px; resize:vertical; line-height:1.6; }
      .rw-ws-buttons { display:flex; flex-wrap:wrap; gap:7px; margin-top:10px; }
      .rw-ws-buttons button { min-height:35px; padding:0 11px; border:1px solid #ded6e9; border-radius:9px; background:#fff; color:#51436f; font:700 11px ui-sans-serif,system-ui,sans-serif; cursor:pointer; }
      .rw-ws-buttons button.primary { border-color:#51436f; background:#51436f; color:#fff; }
      .rw-ws-buttons button:disabled { opacity:.5; cursor:not-allowed; }
      .rw-ws-status { min-height:19px; margin:9px 0 0; color:#625a6c; font-size:11px; }
      .rw-ws-status[data-state="error"] { color:#9a4646; }
      .rw-ws-live { display:inline-flex; align-items:center; gap:6px; color:#4c765a; font-weight:700; }
      .rw-ws-live::before { content:""; width:8px; height:8px; border-radius:50%; background:#69a477; }
      .rw-ws-note, .rw-ws-disclosure { color:#746d7c; font-size:10px; line-height:1.55; }
      .rw-ws-consent { display:flex!important; grid-template-columns:18px 1fr; align-items:start; gap:8px!important; font-weight:500!important; color:#625a6c!important; }
      .rw-ws-consent input { width:16px!important; min-height:16px!important; margin:1px 0 0; }
      .rw-ws-result { padding:11px; border-radius:11px; background:#f2eef8; }
      .rw-ws-result h3 { margin:0 0 5px; font-size:14px; }
      .rw-ws-result p { margin:4px 0; }
      .rw-ws-result ol { padding-left:18px; }
      .rw-ws-original, .rw-ai-preview { max-height:110px; overflow:auto; white-space:pre-wrap; overflow-wrap:anywhere; color:#635b6e; }
      .rw-ws-content :focus-visible, .rw-ws-close:focus-visible, .rw-ws-buttons button:focus-visible { outline:3px solid #76619e; outline-offset:2px; }
      @media(max-width:480px) { .rw-workspace { right:8px; bottom:8px; width:calc(100vw - 16px); max-height:70vh; } }
    `;
    root.append(style);

    let active = "";
    let notesInitialized = false;
    let notesReady = false;
    const notesPrefix = "rwNotesRevision:";
    const noteVersions = new Map();
    const noteDrafts = new Map();
    const removedRevisions = new Set();
    let notesCleanup = null;
    let notesUsage = "Measuring storage…";
    let usageGeneration = 0;
    const pageNotebook = `page:${location.href.split("#")[0]}`;
    let notebook = pageNotebook;
    let notesBusy = false;
    let notesLoadTask = null;
    let notesWrite = null;
    let notesImport = null;
    let captureBusy = false;
    let notesMessage = "Drafts stay here while you switch notebooks or tools. Choose Save before leaving the page.";
    const pageLabel = `Page: ${document.title || location.pathname}`;
    let readingText = "";
    let recognition = null;
    let listening = false;
    let starting = false;
    let dictationWanted = false;
    let dictationSession = 0;
    let paused = false;
    let dictationTarget = null;
    let transcript = "";
    let dictationMessage = "Ready when you are.";
    let docsTypingQueue = Promise.resolve();
    let docsNeedsSpace = false;
    let docsChecking = false;
    let lookupWord = "";
    let assistantOriginal = "";
    let assistantSource = "";
    let assistantPending = null;
    let assistantBusy = false;
    let assistantMessage = "Choose an action to review the exact text before sending.";
    let assistantError = false;
    const assistantResults = [];
    let language = "en";
    let readingMessage = "Read Aloud is ready.";
    let readingState = "";
    let readingGeneration = 0;
    let readingSourceVersion = -1;
    let lookupGeneration = 0;
    let vocabularyResult = "";
    let vocabularyMessage = "No request has been sent.";
    let editableRange = null;
    let inputCaret = null;
    let vocabularyActivation = 0;
    let activationLookupWord = "";
    let vocabularyTouched = false;
    let vocabularyWordEdited = false;
    let vocabularyManualRevision = -1;
    let highlightMessage = "Select text on the page, then choose a color.";
    let highlightBusy = false;
    let vocabularySelection = "";
    let vocabularyAutoTimer = null;
    let automaticLookup = false;

    const selection = () => String(getSelectionText() || "").trim();
    const selectedVocabularyWord = (value = selection()) => (String(value || "").normalize("NFKC").replace(/[\u00AD\u200B-\u200D\uFEFF]/gu, "").trim().split(/\s+/u)[0] || "")
      .replace(/^[^\p{L}\p{N}\p{M}]+|[^\p{L}\p{N}\p{M}]+$/gu, "");
    const esc = (value) => String(value).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    })[c]);
    const status = (message, error = false) => {
      const node = host.querySelector(".rw-ws-status");
      if (node) {
        node.textContent = message;
        node.dataset.state = error ? "error" : "";
      }
    };
    const dictationStatus = (message, error = false) => {
      dictationMessage = message;
      if (active === "speech-input") status(message, error);
      updateDock();
    };
    const readingStatus = (message, error = false) => {
      readingMessage = message;
      if (/finished|stopped|could not|not available/i.test(message) || error) readingState = "";
      else if (/paused/i.test(message)) readingState = "Paused";
      else readingState = "Reading";
      if (active === "read-aloud") status(message, error);
      updateDock();
    };
    const editable = (node) => {
      if (!(node instanceof HTMLElement) || !node.isConnected) return false;
      if (node.matches("textarea,input") && !node.matches("input[type=password],input:disabled,textarea:disabled")) {
        if (node.tagName === "INPUT" && !["text", "search", "url", "tel"].includes(node.type)) return false;
        return !node.disabled && !node.readOnly;
      }
      return node.isContentEditable && !node.closest("[aria-disabled='true']");
    };

    function rememberCaret() {
      if (!editable(dictationTarget)) return;
      if (dictationTarget.matches("input,textarea")) {
        inputCaret = { target: dictationTarget, start: dictationTarget.selectionStart, end: dictationTarget.selectionEnd };
      } else {
        const selected = window.getSelection();
        if (selected?.rangeCount && dictationTarget.contains(selected.anchorNode) && dictationTarget.contains(selected.focusNode)) {
          editableRange = selected.getRangeAt(0).cloneRange();
        }
      }
    }
    const rememberTarget = (node) => {
      let target = node instanceof HTMLElement ? node : node?.parentElement;
      if (isDocumentEditor() && target?.closest(".kix-appview-editor, .kix-page")) docsNeedsSpace = false;
      while (target?.parentElement?.isContentEditable && target.isContentEditable) target = target.parentElement;
      const next = editable(target) ? target : null;
      if (next !== dictationTarget) { inputCaret = null; editableRange = null; }
      dictationTarget = next;
      rememberCaret();
    };
    document.addEventListener("focusin", (event) => {
      if (!event.composedPath().includes(root.host)) rememberTarget(event.target);
    }, true);
    document.addEventListener("pointerdown", (event) => {
      if (!event.composedPath().includes(root.host)) rememberTarget(event.target);
      else rememberCaret();
    }, true);
    if (editable(document.activeElement)) rememberTarget(document.activeElement);
    document.addEventListener("selectionchange", () => {
      if (document.activeElement === dictationTarget || dictationTarget?.isContentEditable) rememberCaret();
    });
    for (const type of ["select", "keyup", "pointerup", "input"]) {
      document.addEventListener(type, (event) => {
        if (type === "select" && document.activeElement !== event.target) return;
        if (!event.composedPath().includes(root.host) && editable(event.target)) rememberTarget(event.target);
      }, true);
    }

    function header(title, description) {
      return `<button class="rw-ws-back" type="button" data-ws="back" aria-label="Back to main toolbar">‹ Back</button><div class="rw-ws-head"><div><h2>${title}</h2><p>${description}</p></div><button class="rw-ws-close" type="button" data-ws="minimize" aria-label="${active === "speech-input" ? "Minimize and stop microphone" : active === "read-aloud" ? "Minimize and stop reading" : "Minimize workspace without stopping"}">−</button><button class="rw-ws-close" type="button" data-ws="deactivate" aria-label="Close and deactivate this tool">×</button></div>`;
    }
    const names = { "read-aloud": "Read Aloud", "speech-input": "Voice to Text", "typing-notes": "Typing Notes", highlight: "Highlight", dictionary: "Vocabulary Search", "ai-assistant": "AI Assistant" };
    function getStates() {
      const states = {};
      if (active) states[active] = host.hidden ? "Minimized" : "Open";
      if (readingState) states["read-aloud"] = readingState;
      if (listening || starting || paused) states["speech-input"] = paused ? "Paused" : listening ? "Listening" : "Starting";
      return states;
    }
    function updateDock() {
      const buttons = [];
      if (active && host.hidden) buttons.push(`<button type="button" data-ws="restore" data-id="${active}">Open ${names[active]}</button>`);
      if (readingState) buttons.push(`<button type="button" data-ws="restore" data-id="read-aloud">${esc(readingState)} · Read Aloud</button><button type="button" data-ws="stop">Stop reading</button>`);
      if (listening || starting || paused) buttons.push(`<button type="button" data-ws="restore" data-id="speech-input">${paused ? "Paused" : listening ? "Listening" : "Starting"} · Voice to Text</button><button type="button" data-ws="dictation-stop">Stop microphone</button>`);
      dock.innerHTML = buttons.join("");
      dock.hidden = !buttons.length;
      host.style.bottom = "";
      host.style.maxHeight = "";
      if (!dock.hidden && !host.hidden) {
        const dockBounds = dock.getBoundingClientRect();
        const workspaceBounds = host.getBoundingClientRect();
        if (dockBounds.right + 8 > workspaceBounds.left) {
          host.style.bottom = `${dockBounds.height + 24}px`;
          host.style.maxHeight = `min(76vh, 620px, calc(100dvh - ${dockBounds.height + 40}px))`;
        }
      }
      onStateChange();
    }
    function playReading() {
      const generation = ++readingGeneration;
      readingSourceVersion = getReadingVersion();
      readingState = "Starting";
      readingMessage = "Starting Read Aloud…";
      updateDock();
      Promise.resolve(startReading(readingText, window.__rwSpeechSpeed || 1, window.__rwSpeechVoice || "", (message, error) => {
        if (generation === readingGeneration) readingStatus(message, error);
      })).then((ok) => { if (!ok && generation === readingGeneration) readingStatus("Read aloud is not available in this browser.", true); })
        .catch(() => { if (generation === readingGeneration) readingStatus("The browser could not start reading.", true); });
    }
    function stopReading() {
      readingGeneration += 1;
      cancelReading();
      readingStatus("Read aloud stopped.");
    }
    function clearReadingSource() {
      stopReading();
      readingText = "";
    }
    function stopVocabulary() {
      clearTimeout(vocabularyAutoTimer);
      lookupGeneration += 1;
    }
    function render() {
      if (!active) { host.hidden = true; return; }
      host.hidden = false;
      const content = {
        "read-aloud": renderReading,
        "speech-input": renderDictation,
        "typing-notes": renderNotes,
        highlight: renderHighlight,
        dictionary: renderVocabulary,
        "ai-assistant": renderAssistant,
      }[active];
      host.innerHTML = content ? content() : "";
      updateDock();
    }
    function renderReading() {
      const voices = window.speechSynthesis?.getVoices?.() || [];
      const speed = Number(window.__rwSpeechSpeed || 1);
      const voice = window.__rwSpeechVoice || "";
      return `${header("Read Aloud", "Keep listening while you read the page.")}<div class="rw-ws-content">
        <p class="rw-ws-note">Reads visible text in natural phrases. 1× is a slower, comfortable pace. Yellow marks the reading paragraph (or visible text block in Docs); dark blue follows the spoken word when the voice provides word timing. Without word timing, only the yellow context is shown.</p>
        <label for="rw-read-speed">Reading speed <span class="rw-speed-value">${speed.toFixed(1)}×</span><input id="rw-read-speed" type="range" min="0.5" max="2" step="0.1" value="${speed}"></label>
        <label for="rw-read-voice">Voice<select id="rw-read-voice"><option value="">Default browser voice</option>${voices.map((item) => `<option value="${esc(item.voiceURI)}" ${item.voiceURI === voice ? "selected" : ""}>${esc(item.name)}${item.lang ? ` (${esc(item.lang)})` : ""}</option>`).join("")}</select></label>
        <div class="rw-ws-buttons"><button type="button" class="primary" data-ws="resume">Play / Resume</button><button type="button" data-ws="pause">Pause</button><button type="button" data-ws="restart">Restart</button><button type="button" data-ws="stop">Stop</button></div>
        <p class="rw-ws-status" role="status" aria-live="polite">${esc(readingMessage)}</p></div>`;
    }
    function renderDictation() {
      return `${header("Voice to Text", "Speak naturally; review the words as they appear.")}<div class="rw-ws-content">
        <p class="rw-ws-note">Your browser may process speech using its speech service. Microphone permission is required. No audio is saved by this extension.</p>
        <p class="rw-ws-status" role="status" aria-live="polite">${listening ? '<span class="rw-ws-live">Listening</span>' : esc(dictationMessage)}</p>
        ${isDocumentEditor() ? '<p class="rw-ws-note">Place your cursor in the editable document, then choose Voice to Text or Start dictation. Your words go directly to that cursor automatically.</p>' : ""}
        <label for="rw-dictation-transcript">${isDocumentEditor() ? "Manual transcript (not used for document dictation)" : "Transcript"}</label><textarea id="rw-dictation-transcript" placeholder="${isDocumentEditor() ? "Dictation goes directly into the document, not this box." : "If there is no editable field on the page, your words will appear here."}">${esc(transcript)}</textarea>
        <div class="rw-ws-buttons"><button class="primary" type="button" data-ws="dictation-toggle" ${starting || listening ? "disabled" : ""}>${listening ? "Listening" : starting ? "Starting…" : paused ? "Resume" : "Start dictation"}</button><button type="button" data-ws="dictation-pause" ${!listening ? "disabled" : ""}>Pause</button><button type="button" data-ws="dictation-stop" ${!listening && !paused && !starting ? "disabled" : ""}>Stop</button></div>
      </div>`;
    }
    function renderNotes() {
      const draft = getNoteDraft();
      const books = new Map([[pageNotebook, pageLabel]]);
      for (const record of sortedNotes()) books.set(record.notebook, record.label);
      for (const [id, value] of noteDrafts) books.set(id, value.label);
      const versions = sortedNotes(notebook);
      const heads = noteHeads(notebook);
      return `${header("Typing Notes", "A quiet space beside your page.")}<div class="rw-ws-content">
        <label for="rw-notebook">Notebook<select id="rw-notebook" ${!notesReady || notesBusy ? "disabled" : ""}>${[...books].map(([id, label]) => `<option value="${esc(id)}" ${id === notebook ? "selected" : ""}>${esc(label)}</option>`).join("")}</select></label>
        <label for="rw-notebook-name">New notebook name<input id="rw-notebook-name" maxlength="80" placeholder="For example, Biology"></label>
        <div class="rw-ws-buttons"><button type="button" data-ws="new-notebook" ${!notesReady || notesBusy ? "disabled" : ""}>Create notebook</button>${!notesReady ? '<button type="button" data-ws="retry-notes">Retry loading notes</button>' : ""}</div>
        <label for="rw-note-version">Saved versions<select id="rw-note-version" ${!notesReady || notesBusy ? "disabled" : ""}><option value="">Choose a saved version to review</option>${versions.slice().reverse().map((record) => `<option value="${esc(record.id)}">${esc(new Date(record.time).toLocaleString())} · ${esc(record.id.slice(-8))}${heads.some(item => item.id === record.id) ? " · latest branch" : ""}</option>`).join("")}</select></label>
        ${heads.length > 1 ? '<p class="rw-ws-note" role="status">Concurrent edits: multiple saved versions were kept. Review Saved versions; no version was overwritten.</p>' : ""}
        <label for="rw-typing-notes">Your notes</label><textarea id="rw-typing-notes" ${notesReady ? "" : "disabled"} placeholder="Capture a thought, question, or reminder…">${esc(draft.text)}</textarea>
        <p class="rw-ws-note">Select visible words, then choose Add to Notes. In Google Docs, keep the selected words on screen; only visible selected words are captured. Saved only on this device. Page notebooks use the full page URL without its #fragment, including query parameters. Named notebooks can be shared across tabs. Export includes your current draft; Save keeps a version.</p>
        <div class="rw-ws-buttons"><button class="primary" type="button" data-ws="save-notes" ${!notesReady || notesBusy ? "disabled" : ""}>Save notes</button><button type="button" data-ws="copy-notes" ${notesReady ? "" : "disabled"}>Copy notes</button><button type="button" data-ws="export-notes" ${notesReady ? "" : "disabled"}>Export notebook</button><button type="button" data-ws="import-notes" ${!notesReady || notesBusy ? "disabled" : ""}>Import notebook</button></div>
        <p class="rw-ws-note" id="rw-notes-usage">${esc(notesUsage)}</p>
        <div class="rw-ws-buttons"><button type="button" data-ws="clean-history" ${!notesReady || notesBusy ? "disabled" : ""}>Clean up history</button><button type="button" data-ws="delete-notebook" ${!notesReady || notesBusy ? "disabled" : ""}>Delete saved notebook</button></div>
        ${notesCleanup ? `<section class="rw-ws-result" aria-label="Notebook cleanup confirmation">
          <h3>${notesCleanup.history ? "Remove older history" : "Delete saved notebook"}: ${esc(notesCleanup.label)}</h3>
          <p>Permanently remove ${notesCleanup.ids.length} saved versions from this device. This cannot be undone. ${notesCleanup.history ? "Every latest branch is kept." : "All saved versions listed when you opened this confirmation will be removed."} New saves and unsaved drafts in every open tab are kept. Drafts need Save or Export before leaving their page.</p>
          <p>Export this notebook first if you may need these versions again.</p>
          <div class="rw-ws-buttons"><button type="button" data-ws="export-notes">Export notebook before removal</button><button type="button" data-ws="confirm-cleanup" ${notesBusy ? "disabled" : ""}>Permanently remove saved versions</button><button type="button" data-ws="cancel-cleanup" ${notesBusy ? "disabled" : ""}>Cancel cleanup</button></div>
        </section>` : ""}
        <input id="rw-import-file" type="file" accept=".json,application/json" hidden aria-label="Choose exported notebook JSON">
        ${notesImport ? `<section class="rw-ws-result" aria-label="Notebook import preview">
          <h3>Import preview: ${esc(notesImport.label)}</h3>
          <p>${notesImport.versions.length} saved versions and the exported draft.</p>
          <p>${notesImportConflicts(notesImport)}</p>
          <p>Restore as a new notebook named ${esc(notesImport.label + " (restored)")}. Existing notes and unsaved drafts will not be changed.</p>
          <div class="rw-ws-buttons"><button class="primary" type="button" data-ws="confirm-import" ${notesBusy ? "disabled" : ""}>Restore notebook copy</button><button type="button" data-ws="cancel-import" ${notesBusy ? "disabled" : ""}>Cancel import</button></div>
        </section>` : ""}
        <p class="rw-ws-status" role="status" aria-live="polite">${esc(notesMessage)}</p></div>`;
    }
    function validateNotesImport(text) {
      const data = JSON.parse(text);
      const object = value => value && typeof value === "object" && !Array.isArray(value);
      if (!object(data) || data.format !== "read-write-notebook" || data.version !== 1
        || typeof data.label !== "string" || !data.label.trim() || typeof data.draft !== "string"
        || !Array.isArray(data.versions) || data.versions.length > 10000) {
        throw new Error("Not a supported version 1 notebook export.");
      }
      const records = new Map();
      let sourceNotebook;
      for (const record of data.versions) {
        if (!object(record) || typeof record.id !== "string" || !record.id
          || typeof record.notebook !== "string" || !record.notebook
          || typeof record.label !== "string" || !record.label.trim()
          || typeof record.text !== "string" || typeof record.parent !== "string"
          || !Number.isSafeInteger(record.time) || record.time < 0 || record.time >= 8640000000000000
          || records.has(record.id) || (sourceNotebook !== undefined && sourceNotebook !== record.notebook)) {
          throw new Error("The export contains an invalid or duplicate saved version.");
        }
        sourceNotebook = record.notebook;
        records.set(record.id, record);
      }
      // Validate every parent and reject cycles, including disconnected branches.
      const checked = new Set();
      for (const record of records.values()) {
        const path = new Set();
        let id = record.id;
        while (id && !checked.has(id)) {
          if (!records.has(id) || path.has(id)) throw new Error("The export has missing or circular version history.");
          path.add(id);
          id = records.get(id).parent;
        }
        for (const visited of path) checked.add(visited);
      }
      // Copy only known fields; never use file-supplied keys for storage writes.
      return { label: data.label, draft: data.draft, versions: [...records.values()].map(
        ({ id, notebook, label, text, parent, time }) => ({ id, notebook, label, text, parent, time })) };
    }
    function notesImportConflicts(data) {
      const ids = data.versions.filter(record => noteVersions.has(record.id)).length;
      const source = data.versions[0]?.notebook;
      const books = new Map([...noteVersions.values()].map(record => [record.notebook, record.label]));
      for (const [id, draft] of noteDrafts) books.set(id, draft.label);
      const matches = [...books].filter(([id, label]) => id === source || label === data.label);
      return `${matches.length} existing notebook name/ID conflicts; ${ids} saved-version ID conflicts. All imported IDs will be replaced; nothing will be overwritten.`;
    }
    async function previewNotesImport(file) {
      if (!notesReady || notesBusy || !file) return;
      notesImport = null;
      notesBusy = true;
      notesMessage = "Checking notebook file…";
      refreshNotesView();
      try {
        if (file.size > 5 * 1024 * 1024) throw new Error("Notebook files must be 5 MB or smaller.");
        notesImport = validateNotesImport(await file.text());
        notesMessage = "Review the import preview, then restore or cancel. Nothing has been saved yet.";
      } catch (error) {
        notesMessage = `Import rejected. ${error instanceof SyntaxError ? "The file is not valid JSON." : error.message} Existing notes are unchanged.`;
      } finally {
        notesBusy = false;
        refreshNotesView();
      }
    }
    async function restoreNotesImport() {
      if (!notesReady || notesBusy || !notesImport) return;
      const data = notesImport;
      const destination = `named:${crypto.randomUUID()}`;
      const label = `${data.label} (restored)`;
      const ids = new Map(data.versions.map(record => [record.id, crypto.randomUUID()]));
      const versions = data.versions.map(record => ({ ...record, id: ids.get(record.id),
        notebook: destination, label, parent: ids.get(record.parent) || "" }));
      const latest = versions.slice().sort((a, b) => a.time - b.time || a.id.localeCompare(b.id)).at(-1);
      const draft = { id: crypto.randomUUID(), notebook: destination, label, text: data.draft,
        parent: latest?.id || "", time: Math.max(Date.now(), (latest?.time || 0) + 1) };
      versions.push(draft);
      notesBusy = true;
      notesMessage = "Restoring notebook…";
      refreshNotesView();
      try {
        // One quota-checked storage operation, using only fresh keys. Never delete
        // or update existing records, even if another tab saves during import.
        notesWrite = chrome.storage.local.set(Object.fromEntries(versions.map(record => [`${notesPrefix}${record.id}`, record])));
        await notesWrite;
        for (const record of versions) acceptNote(`${notesPrefix}${record.id}`, record);
        noteDrafts.set(destination, { text: draft.text, base: draft.id, label, dirty: false });
        notesImport = null;
        // Keep the current editor and its draft in place, including in-flight typing.
        notesMessage = `Restored ${label}. Choose it in Notebook to open it. Existing notes and drafts were kept.`;
      } catch {
        notesMessage = "Notebook could not be restored. Existing notes and drafts were kept. Retry or cancel the import.";
      } finally {
        notesBusy = false;
        notesWrite = null;
        refreshNotesView();
      }
    }
    // Each save owns a unique key. A read/modify/write notebook object would lose
    // simultaneous cross-tab saves because chrome.storage has no compare-and-swap.
    function sortedNotes(id) {
      return [...noteVersions.values()].filter(record => !id || record.notebook === id)
        .sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
    }
    function noteHeads(id) {
      const versions = sortedNotes(id);
      const parents = new Set(versions.map(record => record.parent));
      return versions.filter(record => !parents.has(record.id));
    }
    function getNoteDraft(id = notebook) {
      if (!noteDrafts.has(id)) {
        const latest = sortedNotes(id).at(-1);
        noteDrafts.set(id, { text: latest?.text || "", base: latest?.id || "", dirty: false, label: latest?.label || pageLabel });
      }
      return noteDrafts.get(id);
    }
    function acceptNote(key, record) {
      if (!key.startsWith(notesPrefix) || !record || record.id !== key.slice(notesPrefix.length)
        || removedRevisions.has(record.id)
        || typeof record.notebook !== "string" || typeof record.label !== "string"
        || typeof record.text !== "string" || typeof record.parent !== "string" || !Number.isFinite(record.time)) return false;
      noteVersions.set(record.id, record);
      return true;
    }
    function refreshNotesView() {
      if (active !== "typing-notes" || host.hidden) return;
      // Storage notifications must not interrupt typing or erase the notebook name.
      const focused = root.activeElement;
      const focusId = focused?.id;
      const start = focused?.selectionStart;
      const end = focused?.selectionEnd;
      const name = host.querySelector("#rw-notebook-name")?.value;
      const scrollTop = host.scrollTop;
      render();
      if (name) host.querySelector("#rw-notebook-name").value = name;
      const replacement = focusId && host.querySelector(`#${focusId}`);
      if (replacement) {
        replacement.focus({ preventScroll: true });
        if (typeof start === "number" && replacement.setSelectionRange) replacement.setSelectionRange(start, end);
      }
      host.scrollTop = scrollTop;
    }
    function syncNoteDrafts() {
      for (const [id, draft] of noteDrafts) {
        if (removedRevisions.has(draft.base)) {
          draft.base = "";
          if (!draft.dirty) noteDrafts.delete(id);
          if (!draft.dirty && id === notebook && !sortedNotes(id).length) {
            notebook = pageNotebook;
            notesCleanup = null;
          }
          if (id === notebook) notesMessage = draft.dirty
            ? "Saved versions were removed. Your unsaved draft is still here; Save creates a new version, or Export it."
            : "Saved versions were removed. Only remaining saved versions are shown.";
          if (!draft.dirty) continue;
        }
        const latest = sortedNotes(id).at(-1);
        if (!latest || latest.id === draft.base) continue;
        if (draft.dirty) {
          if (id === notebook) notesMessage = "Another tab saved this notebook. Your draft is unchanged. Save to keep a separate version, or review Saved versions.";
        } else {
          Object.assign(draft, { text: latest.text, base: latest.id, label: latest.label });
          if (id === notebook) notesMessage = "Notebook updated from another tab.";
        }
      }
    }
    async function measureNotesUsage() {
      const generation = ++usageGeneration;
      const id = notebook;
      const keys = sortedNotes().map(record => notesPrefix + record.id);
      const currentKeys = sortedNotes(id).map(record => notesPrefix + record.id);
      try {
        const [current, notes, total] = await Promise.all([
          chrome.storage.local.getBytesInUse(currentKeys),
          chrome.storage.local.getBytesInUse(keys),
          chrome.storage.local.getBytesInUse(null)
        ]);
        if (generation !== usageGeneration || id !== notebook) return;
        const bytes = value => `${value.toLocaleString()} bytes`;
        const quota = chrome.storage.local.QUOTA_BYTES;
        notesUsage = `This notebook: ${bytes(current)} (${currentKeys.length} versions). All notebooks: ${bytes(notes)}. Extension storage: ${bytes(total)}${quota ? ` of ${bytes(quota)}` : ""}. Unsaved drafts are not included.`;
      } catch {
        if (generation !== usageGeneration) return;
        notesUsage = "Storage usage unavailable. Your notes and drafts are unchanged.";
      }
      refreshNotesView();
    }
    function forgetNote(id) {
      removedRevisions.add(id);
      noteVersions.delete(id);
    }
    function prepareNotesCleanup(history) {
      const heads = new Set(noteHeads(notebook).map(record => record.id));
      const ids = sortedNotes(notebook).filter(record => !history || !heads.has(record.id)).map(record => record.id);
      if (!ids.length) {
        notesMessage = history ? "No older history to remove. Every latest branch is kept." : "No saved versions to remove. Your draft is unchanged.";
      } else {
        notesCleanup = { notebook, label: getNoteDraft().label, history, ids };
      }
      refreshNotesView();
    }
    async function cleanupNotes() {
      if (!notesReady || notesBusy || !notesCleanup) return;
      const cleanup = notesCleanup;
      notesBusy = true;
      refreshNotesView();
      try {
        // Remove only the explicitly confirmed snapshot, never a concurrent save.
        const keys = cleanup.ids.map(id => notesPrefix + id);
        // Retire the migration source too, so reopening Notes cannot restore it.
        if (cleanup.ids.includes("legacy")) keys.push("rwFloatingNotes");
        notesWrite = chrome.storage.local.remove(keys);
        await notesWrite;
        for (const id of cleanup.ids) forgetNote(id);
        syncNoteDrafts();
        notesCleanup = null;
        notesMessage = "Saved versions removed. Unsaved drafts and new saves were kept. Save or Export any draft before leaving its page.";
      } catch {
        notesMessage = "Saved versions could not be removed. Your draft is still here; retry cleanup.";
      } finally {
        notesBusy = false;
        notesWrite = null;
        refreshNotesView();
        void measureNotesUsage();
      }
    }
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      let changed = false;
      for (const [key, change] of Object.entries(changes)) {
        if (key.startsWith(notesPrefix) && !change.newValue) {
          forgetNote(key.slice(notesPrefix.length));
          changed = true;
        }
        if (change.newValue && acceptNote(key, change.newValue)) changed = true;
      }
      if (changed && notesReady) { syncNoteDrafts(); refreshNotesView(); }
      if (notesReady) void measureNotesUsage();
    });
    function loadNotes() {
      if (!notesLoadTask) notesLoadTask = readNotes().finally(() => { notesLoadTask = null; });
      return notesLoadTask;
    }
    async function readNotes() {
      notesInitialized = true;
      notesReady = false;
      notesMessage = "Loading saved notes…";
      refreshNotesView();
      try {
        const values = await chrome.storage.local.get(null);
        for (const [key, value] of Object.entries(values)) acceptNote(key, value);
        // Deterministic migration is safe when multiple pages initialize at once.
        // Keep the original key untouched as an additional backup.
        if (typeof values.rwFloatingNotes === "string" && values.rwFloatingNotes
          && !noteVersions.has("legacy") && !removedRevisions.has("legacy")) {
          const legacy = { id: "legacy", notebook: "legacy", label: "Imported notes", text: values.rwFloatingNotes, parent: "", time: 0 };
          await chrome.storage.local.set({ [`${notesPrefix}legacy`]: legacy });
          acceptNote(`${notesPrefix}legacy`, legacy);
        }
        notesReady = true;
        // Discard only the empty placeholder created while the initial load ran.
        if (!getNoteDraft().dirty) noteDrafts.delete(notebook);
        notesMessage = noteVersions.has("legacy")
          ? "Your previous note is safe in Imported notes. This page has its own notebook."
          : "This page has its own notebook. Choose Save before leaving the page.";
      } catch {
        notesInitialized = false;
        notesMessage = "Could not load saved notes. Retry loading; existing notes have not been changed.";
      }
      refreshNotesView();
      if (notesReady) void measureNotesUsage();
    }
    async function saveNote(id = notebook) {
      if (!notesReady || notesBusy) return false;
      const draft = getNoteDraft(id);
      const record = { id: crypto.randomUUID(), notebook: id, label: draft.label, text: draft.text, parent: draft.base, time: Date.now() };
      notesBusy = true;
      let saved = false;
      refreshNotesView();
      try {
        notesWrite = chrome.storage.local.set({ [`${notesPrefix}${record.id}`]: record });
        await notesWrite;
        acceptNote(`${notesPrefix}${record.id}`, record);
        // Editing can continue while the asynchronous write is in progress.
        draft.base = removedRevisions.has(record.id) ? "" : record.id;
        draft.dirty = removedRevisions.has(record.id) || draft.text !== record.text;
        notesMessage = removedRevisions.has(record.id) ? "This saved version was removed in another tab. Your draft is still here; Save or Export it."
          : draft.dirty ? "Version saved. Your newer edits still need Save."
          : noteHeads(id).length > 1 ? "Notes saved as a separate version. Concurrent edits are available in Saved versions." : "Notes saved on this device.";
        saved = true;
      } catch {
        notesMessage = "Notes could not be saved. Your draft is still here; retry or export it.";
      } finally { notesBusy = false; notesWrite = null; refreshNotesView(); }
      return saved;
    }
    async function addSelectionToNotes(text) {
      if (captureBusy) return;
      const captured = String(text || "").trim();
      const destination = notebook;
      active = "typing-notes";
      host.hidden = false;
      render();
      if (!captured) {
        if (!notesReady) await loadNotes();
        notesMessage = "Highlight words in the page or Doc, then click Add to Notes. Nothing was added.";
        refreshNotesView();
        return;
      }
      captureBusy = true;
      try {
        if (!notesReady) await loadNotes();
        if (!notesReady) {
          notesMessage = "Notes could not load. Your existing notes were not changed. Retry loading, then select the text again.";
          return;
        }
        if (notesWrite) await notesWrite.catch(() => {});
        const draft = getNoteDraft(destination);
        draft.text += (draft.text ? "\n\n" : "") + captured;
        draft.dirty = true;
        if (await saveNote(destination)) notesMessage = draft.dirty
          ? "Selected text saved. Your newer edits are still in the draft; choose Save notes."
          : "Selected text added and saved. Your previous notes were kept.";
        else notesMessage = "Selected text is in your draft but could not be saved. Retry Save notes or export it.";
      } finally { captureBusy = false; refreshNotesView(); updateDock(); }
    }
    function renderHighlight() {
      const colors = { pink: "#f7cde1", yellow: "#ffe37a", blue: "#b9defa", green: "#cce9c5" };
      return `${header("Highlight", "Mark selected parts of your text.")}<div class="rw-ws-content">
        <p class="rw-ws-note">Select text, then click a color to highlight it. Click the same color again to remove it, or choose another color to change it.</p>
        <div class="rw-ws-buttons">${Object.entries(colors).map(([color, background]) =>
          `<button type="button" data-ws="highlight-color" data-color="${color}" style="background:${background};color:#211d26" ${highlightBusy ? "disabled" : ""}>${color[0].toUpperCase() + color.slice(1)}</button>`).join("")}</div>
        <p class="rw-ws-status" role="status" aria-live="polite">${esc(highlightMessage)}</p>
        ${isDocumentEditor() ? '<p class="rw-ws-note">Docs highlights are extension overlays, not edits to your document. Quotes are saved locally; color overlays reset when you reload Docs.</p>' : ""}
      </div>`;
    }
    function renderVocabulary() {
      const provider = window.ReadWriteDictionaryProvider;
      const languages = provider?.LANGUAGES || {};
      return `${header("Vocabulary Search", "Highlight a word, then click Vocabulary Search to look it up.")}<div class="rw-ws-content">
        <div class="rw-vocab-controls" style="position:sticky;top:0;background:#fcfaff;z-index:1;padding-bottom:8px">
        <label for="rw-vocab-word">Select a word or type here</label><input id="rw-vocab-word" type="text" maxlength="80" value="${esc(lookupWord)}" placeholder="Select or type a word" aria-describedby="rw-vocab-help">
        <div class="rw-ws-buttons"><button class="primary" type="button" data-ws="lookup">Search</button><button type="button" data-ws="save-word">Save word</button></div>
        <p class="rw-ws-note" id="rw-vocab-help">Select a word while this tool is open to search automatically. Or type a word and press Enter or Search. Your definition appears below.</p>
        </div>
        <p class="rw-ws-status" role="status" aria-live="polite">${esc(vocabularyMessage)}</p><div class="rw-ws-result" data-vocab-result role="region" aria-label="Word definition" tabindex="-1" style="max-height:240px;overflow:auto" ${vocabularyResult ? "" : "hidden"}>${vocabularyResult}</div>
        <details><summary>Language and dictionary information</summary>
        <label for="rw-vocab-language">Word language<select id="rw-vocab-language" aria-describedby="rw-vocab-definition-language">${Object.entries(languages).map(([code, item]) => `<option value="${esc(code)}" ${code === language ? "selected" : ""}>${esc(item.label)}</option>`).join("")}</select></label>
        <p class="rw-ws-note" id="rw-vocab-definition-language">${esc(provider?.DEFINITION_LANGUAGE_NOTE || "")}</p>
        <p class="rw-ws-disclosure">Selecting a word while Vocabulary is open, opening it with a selected word, or pressing Search sends that word to the selected dictionary provider, along with your IP address and normal request metadata. English may also be checked in Wiktionary for word forms. Clicking a base-form lookup sends that base form. The page and its URL are not sent. Provider logging and retention rules apply.</p>
        <p class="rw-ws-note" data-vocab-provider>Source: ${esc(provider?.getLanguage(language)?.providerName || "Dictionary provider")}. Coverage varies by word and language.</p>
        </details><p class="rw-ws-note">Auto-search sends only your selected word to the dictionary provider. Close or minimize Vocabulary to stop automatic lookups.</p></div>`;
    }
    function renderAssistant() {
      const actionLabels = { Explain: "Explain a Passage", Vocabulary: "Explain Vocabulary", Simplify: "Simplify Text", Summarize: "Summarize Text" };
      return `${header("AI Assistant", "Bring your question; your text stays visible.")}<div class="rw-ws-content">
        <p class="rw-ws-note">Private, operator-reviewed adult testing only (18+). No access for under-18s during this test. A checkbox does not verify age. Do not enter names, contact details, passwords, or private information. AI is not a person or a replacement for professional advice.</p>
        <label for="rw-ai-input">Text to work with</label><textarea id="rw-ai-input" maxlength="12000" placeholder="Select text on the page or enter your own…">${esc(assistantOriginal)}</textarea>
        <p class="rw-ws-note">Only the text you confirm and chosen action go through your connected backend to OpenAI. The page URL and surrounding content are not sent. The backend does not save or log text or results; hosting metadata and OpenAI API data policies apply. Zero retention is not guaranteed. Avoid private information. OpenAI usage is billed to the backend owner.</p>
        <p class="rw-ws-note">AI is temporarily unavailable without a connected, verified backend. The operator must complete the adult-only provider, account, privacy, and testing review before enabling the service. Choosing an action only prepares a request for your review.</p>
        <div class="rw-ws-buttons"><button type="button" data-ws="ai-connect">Connection settings</button>${["Explain", "Vocabulary", "Simplify", "Summarize"].map(action => `<button type="button" data-ws="ai" data-action="${action}" ${assistantBusy ? "disabled" : ""}>${actionLabels[action]}</button>`).join("")}</div>
        <section data-ai-confirm ${assistantPending ? "" : "hidden"} aria-label="Confirm AI request">
          <h3>Send to OpenAI?</h3><p>Action: <strong>${esc(assistantPending?.action || "")}</strong></p>
          <p>Exact text to send:</p><pre class="rw-ai-preview" tabindex="0">${esc(assistantPending?.text || "")}</pre>
          <p class="rw-ws-note">OpenAI screens your text and its reply for safety. Choosing Send confirms this request only. Cancel sends nothing. Every retry needs new confirmation.</p>
          <div class="rw-ws-buttons"><button type="button" class="primary" data-ws="ai-send">Send to OpenAI</button><button type="button" data-ws="ai-cancel">Cancel</button></div>
        </section>
        <p class="rw-ws-status" role="status" aria-live="polite" data-state="${assistantError ? "error" : ""}">${esc(assistantMessage)}</p>
        <div class="rw-ws-result"><strong>Original selected text</strong><p class="rw-ws-original">${esc(assistantSource || "No page text was selected. Your entered text stays above.")}</p></div>
        <div data-ai-results>${assistantResults.map((item, index) => `<section class="rw-ws-result"><h3>${esc(item.action)} · OpenAI</h3><details><summary>Text sent for this result</summary><p class="rw-ws-original">${esc(item.text)}</p></details><p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(item.result)}</p><p class="rw-ws-note">AI-generated study help can be wrong. Check important information.</p>${item.requestId ? `<p class="rw-ws-note">Reporting sends only a random result identifier to the backend owner, not your text or the AI reply.</p><div class="rw-ws-buttons"><button type="button" data-ws="ai-report" data-index="${index}" ${item.reported || item.reporting ? "disabled" : ""}>${item.reported ? "Concern reported" : item.reporting ? "Reporting…" : "Report unsafe result"}</button></div>` : ""}</section>`).join("")}</div>
        <p class="rw-ws-note">If a result worries you, stop and tell a trusted adult or teacher. Reports are not monitored continuously and are not an emergency service. If someone is in immediate danger, contact local emergency services.</p>
        <p class="rw-ws-note">Results stay in this on-page workspace while you switch tools or minimize it. Reloading or closing this webpage clears them.</p></div>`;
    }
    function assistantStatus(message, error = false, repaint = true) {
      assistantMessage = message;
      assistantError = error;
      if (active === "ai-assistant" && !host.hidden) {
        if (repaint) render();
        else status(message, error);
      }
    }
    function invalidateAssistant() {
      assistantPending = null;
      if (active === "ai-assistant") {
        const confirm = host.querySelector("[data-ai-confirm]");
        if (confirm) confirm.hidden = true;
      }
    }
    function insertText(target, value) {
      if (!editable(target) || !value.trim()) return false;
      const text = value.trim();
      if (target.matches("input,textarea")) {
        const saved = inputCaret?.target === target ? inputCaret : null;
        const start = Math.min(target.value.length, saved?.start ?? target.selectionStart ?? target.value.length);
        const end = Math.min(target.value.length, saved?.end ?? target.selectionEnd ?? start);
        const before = target.value.slice(0, start);
        const after = target.value.slice(end);
        const inserted = `${before && !/\s$/.test(before) ? " " : ""}${text}${after && !/^\s/.test(after) ? " " : ""}`;
        target.setRangeText(inserted, start, end, "end");
        inputCaret = { target, start: target.selectionStart, end: target.selectionEnd };
        target.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: inserted }));
        return true;
      }
      const sel = window.getSelection();
      const cursor = editableRange && target.contains(editableRange.commonAncestorContainer)
        ? editableRange : (sel?.rangeCount && target.contains(sel.anchorNode) ? sel.getRangeAt(0) : null);
      if (cursor && cursor.startContainer.isConnected && cursor.endContainer.isConnected
        && target.contains(cursor.startContainer) && target.contains(cursor.endContainer)) {
        const range = cursor;
        range.deleteContents();
        const node = document.createTextNode(`${text} `);
        range.insertNode(node);
        range.setStartAfter(node);
        range.collapse(true);
        sel.removeAllRanges();
        sel.addRange(range);
        editableRange = range.cloneRange();
      } else return false;
      target.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
      return true;
    }
    function stopDictation() {
      dictationSession += 1;
      dictationWanted = false;
      paused = false; starting = false; listening = false;
      dictationMessage = "Microphone stopped.";
      try { recognition?.abort(); } catch { /* Already stopped by the browser. */ }
      updateDock();
    }
    async function startDictation(userInitiated = false) {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) { dictationStatus("Speech recognition is not supported in this browser.", true); return; }
      if (starting || listening) return;
      const session = dictationSession;
      if (isDocumentEditor()) {
        if (!userInitiated) {
          dictationStatus("Click Voice to Text or Start dictation to begin.", true);
          return;
        }
        if (docsChecking) return;
        docsChecking = true;
        try {
          const connection = await chrome.runtime.sendMessage({ type: "DOCS_TYPING_START" });
          if (!connection?.connected) {
            dictationStatus(connection?.message || "Google Docs typing could not start. Check that this document is editable, then try again. Dictation will not be redirected into Notes or this transcript.", true);
            return;
          }
          if (active !== "speech-input" || host.hidden || session !== dictationSession) return;
        } catch {
          dictationStatus("Google Docs typing could not start. Reload this tab, then click Voice to Text again.", true);
          return;
        } finally { docsChecking = false; }
      }
      if (!recognition) {
        recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = navigator.language || "en-US";
        recognition.onstart = () => {
          starting = false;
          if (!dictationWanted) { recognition.abort(); return; }
          listening = true; paused = false; dictationMessage = "Listening. Speak when ready.";
          if (active === "speech-input" && !host.hidden) render();
          updateDock();
        };
        recognition.onresult = (event) => {
          if (!dictationWanted) return;
          let interim = "";
          for (let i = event.resultIndex; i < event.results.length; i += 1) {
            const phrase = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              if (isDocumentEditor()) {
                const resultSession = dictationSession;
                docsTypingQueue = docsTypingQueue.then(async () => {
                  if (!dictationWanted || resultSession !== dictationSession) return;
                  const text = `${docsNeedsSpace ? " " : ""}${phrase.trim()}`;
                  try {
                    const response = await chrome.runtime.sendMessage({ type: "DOCS_INSERT_TEXT", text });
                    if (!response?.ok) throw new Error(response?.message || "Document typing was not accepted.");
                    docsNeedsSpace = true;
                    dictationStatus("Sent dictation to the connected Google Docs editing cursor.");
                  } catch (error) {
                    dictationWanted = false;
                    recognition?.stop();
                    dictationStatus(`${error.message} Nothing was added to Notes. Uninserted phrase: ${phrase}`, true);
                  }
                });
                continue;
              }
              let inserted = false;
              try { inserted = insertText(dictationTarget, phrase); } catch { /* use the transcript fallback */ }
              if (!inserted) transcript = `${transcript}${transcript ? " " : ""}${phrase}`.trim();
            } else interim += phrase;
          }
          const field = host.querySelector("#rw-dictation-transcript");
          if (field) field.value = transcript;
          if (interim) dictationStatus(`Listening: ${interim}`);
        };
        recognition.onerror = (event) => {
          listening = false;
          starting = false;
          dictationWanted = false;
          paused = false;
          const messages = {
            "not-allowed": "Microphone permission was denied. Allow microphone access in Chrome site settings, then try again.",
            "service-not-allowed": "Speech recognition service permission was denied.",
            "no-speech": "No speech was detected. Start dictation again when ready.",
            network: "The browser speech service could not connect. Check your connection.",
          };
          if (active === "speech-input" && !host.hidden) render();
          dictationStatus(messages[event.error] || `Speech recognition stopped: ${event.error}.`, true);
        };
        recognition.onend = () => {
          listening = false; starting = false;
          if (dictationWanted) {
            dictationWanted = false;
            dictationMessage = "Dictation ended. Choose Start dictation to continue.";
          }
          if (active === "speech-input" && !host.hidden) render();
          updateDock();
        };
      }
      try {
        paused = false;
        starting = true;
        dictationWanted = true;
        recognition.start();
        dictationStatus("Starting microphone. Your browser may ask for permission.");
      } catch {
        starting = false;
        dictationWanted = false;
        dictationStatus("Dictation is already starting. Try again in a moment.", true);
      }
    }
    function activate(id, { userInitiated = false, capturedSelection } = {}) {
      if (id === "ai-assistant" && globalThis.ReadWriteFeatures?.aiAssistantEnabled !== true) return;
      if (active === "dictionary" && id !== active) stopVocabulary();
      if (active === "read-aloud" && id !== active) stopReading();
      if (active === "speech-input" && id !== active) stopDictation();
      if (id === "add-to-notes") {
        if (!userInitiated) return;
        addSelectionToNotes(capturedSelection ?? selection()).catch(() => {
          notesMessage = "Text could not be saved. Existing notes and drafts were not discarded.";
          refreshNotesView();
        });
        return;
      }
      if (id === "dictionary") {
        const selectedWord = selectedVocabularyWord(capturedSelection || selection());
        vocabularySelection = selectedWord;
        const activation = ++vocabularyActivation;
        if (selectedWord) {
          vocabularyWordEdited = false;
          lookupWord = selectedWord;
          invalidateVocabulary("Looking up the highlighted word…");
        }
        const generation = lookupGeneration;
        active = id;
        render();
        const ready = ({ dictionaryLanguage = "en" } = {}) => {
          if (activation !== vocabularyActivation || active !== "dictionary") return;
          if (!vocabularyTouched && window.ReadWriteDictionaryProvider?.getLanguage(dictionaryLanguage)) {
            language = dictionaryLanguage;
            render();
          }
          if (selectedWord && lookupWord === selectedWord && generation === lookupGeneration) {
            activationLookupWord = selectedWord;
            try { host.querySelector('[data-ws="lookup"]')?.click(); }
            finally { activationLookupWord = ""; }
          }
        };
        chrome.storage.local.get("dictionaryLanguage").then(ready).catch(() => ready({ dictionaryLanguage: language }));
        return;
      }
      if (id === "highlight") {
        active = id;
        render();
        return;
      }
      if (active === id) {
        host.hidden = false;
        if (id === "speech-input" && !listening && !starting) startDictation(userInitiated);
        else if (id === "read-aloud") {
          const visibleText = String(getPageText() || "").trim();
          if (userInitiated || !readingState || visibleText !== readingText) {
            readingText = visibleText;
            if (readingText) playReading();
            else { stopReading(); readingStatus("No readable text is visible here. Scroll to the text you want to hear.", true); }
          }
        } else if (id === "ai-assistant" && selection() && selection() !== assistantSource) {
          invalidateAssistant();
          assistantSource = selection(); assistantOriginal = assistantSource; render();
        }
        updateDock();
        return;
      }
      active = id;
      if (id === "read-aloud") {
        readingText = String(getPageText() || "").trim();
        if (!readingText) {
          host.hidden = false; render();
          status(isDocumentEditor()
            ? "Google Docs has not exposed this page’s drawing yet. After updating the extension, reload the Google Docs tab and scroll the document page into view. No menus or metadata will be read instead."
            : "There is no visible readable text here. Scroll to the text you want to hear.", true);
          return;
        }
        render();
        playReading();
      } else if (id === "speech-input") {
        const previouslyFocused = document.activeElement;
        if (!editable(dictationTarget) && editable(previouslyFocused) && !root.host?.contains(previouslyFocused)) dictationTarget = previouslyFocused;
        render();
        startDictation(userInitiated);
        return;
      } else if (id === "typing-notes") {
        if (!notesInitialized) {
          render();
          loadNotes();
          return;
        }
      } else if (id === "ai-assistant") {
        invalidateAssistant();
        const selected = selection();
        if (selected) { assistantOriginal = selected; assistantSource = selected; }
      }
      render();
    }
    function invalidateVocabulary(message) {
      lookupGeneration += 1;
      vocabularyResult = "";
      vocabularyMessage = message;
      if (active !== "dictionary") return;
      const result = host.querySelector("[data-vocab-result]");
      if (result) { result.hidden = true; result.replaceChildren(); }
      status(message);
    }
    function plainText(value) {
      const template = document.createElement("template");
      template.innerHTML = String(value || "");
      return template.content.textContent || "";
    }
    host.addEventListener("input", (event) => {
      if (event.target.id === "rw-typing-notes") {
        Object.assign(getNoteDraft(), { text: event.target.value, dirty: true });
      }
      if (event.target.id === "rw-dictation-transcript") transcript = event.target.value;
      if (event.target.id === "rw-ai-input") {
        assistantOriginal = event.target.value;
        invalidateAssistant();
        assistantStatus(assistantBusy ? "Request in progress. Any result will be labeled with the text already sent." : "Text changed. Choose an action and confirm again. Nothing new was sent.", false, false);
      }
      if (event.target.id === "rw-vocab-word") {
        clearTimeout(vocabularyAutoTimer);
        vocabularyTouched = true;
        vocabularyWordEdited = true;
        selection();
        vocabularyManualRevision = getSelectionVersion();
        lookupWord = event.target.value;
        invalidateVocabulary("Word changed. Press Search.");
      }
      if (event.target.id === "rw-read-speed") {
        window.__rwSpeechSpeed = Number(event.target.value);
        const label = host.querySelector(".rw-speed-value");
        if (label) label.textContent = `${Number(event.target.value).toFixed(1)}×`;
      }
    });
    host.addEventListener("change", async (event) => {
      if (event.target.id === "rw-import-file") await previewNotesImport(event.target.files?.[0]);
      if (event.target.id === "rw-notebook" && notesReady && !notesBusy) {
        notebook = event.target.value;
        notesCleanup = null;
        void measureNotesUsage();
        notesMessage = "Notebook switched. Unsaved drafts stay here until you leave the page.";
        render();
      }
      if (event.target.id === "rw-note-version" && event.target.value && notesReady && !notesBusy) {
        const record = noteVersions.get(event.target.value);
        if (!record || record.notebook !== notebook) return;
        const draft = getNoteDraft();
        if (draft.dirty && !window.confirm("Replace the current unsaved draft with this saved version? Cancel to keep your draft, or export it first.")) {
          event.target.value = ""; return;
        }
        Object.assign(draft, { text: record.text, base: record.id, dirty: true });
        notesMessage = "Reviewing a saved version. Save to keep changes as a new version.";
        render();
      }
      if (event.target.id === "rw-read-speed") {
        await chrome.storage.local.set({ speechSpeed: Number(event.target.value) });
        if (readingState) playReading();
      }
      if (event.target.id === "rw-read-voice") {
        window.__rwSpeechVoice = event.target.value;
        await chrome.storage.local.set({ speechVoice: event.target.value });
        if (readingState) playReading();
      }
      if (event.target.id === "rw-vocab-language") {
        language = event.target.value;
        vocabularyTouched = true;
        invalidateVocabulary("Language changed. Confirm the disclosure before looking up this word.");
        const provider = host.querySelector("[data-vocab-provider]");
        if (provider) provider.textContent = `Source: ${window.ReadWriteDictionaryProvider?.getLanguage(language)?.providerName || "Dictionary provider"}. Coverage varies by word and language.`;
        await chrome.storage.local.set({ dictionaryLanguage: language });
      }
    });
    async function handleClick(event) {
      const button = event.target.closest("[data-ws]");
      if (!button) return;
      const action = button.dataset.ws;
      if (action === "highlight-color") {
        if (highlightBusy) return;
        highlightBusy = true;
        try {
          const result = await applyHighlight(button.dataset.color);
          highlightMessage = result?.message || "Could not apply this highlight.";
        } catch { highlightMessage = "Highlight could not be saved. Please try again."; }
        finally { highlightBusy = false; if (active === "highlight") render(); }
        return;
      }
      if (action === "back") {
        if (active === "dictionary") stopVocabulary();
        if (active === "read-aloud") stopReading();
        if (active === "speech-input") stopDictation();
        host.hidden = true;
        updateDock();
        onBack(active);
        return;
      }
      if (action === "restore") {
        if (active === "dictionary" && button.dataset.id !== active) stopVocabulary();
        if (active === "read-aloud" && button.dataset.id !== active) stopReading();
        if (active === "speech-input" && button.dataset.id !== active) stopDictation();
        active = button.dataset.id;
        render();
        host.querySelector("button")?.focus();
        return;
      }
      if (action === "minimize") {
        if (active === "dictionary") stopVocabulary();
        if (active === "read-aloud") stopReading();
        if (active === "speech-input") stopDictation();
        clearTimeout(vocabularyAutoTimer);
        host.hidden = true; updateDock(); root.querySelector(".rw-launcher")?.focus(); return;
      }
      if (action === "deactivate") {
        if (active === "ai-assistant") invalidateAssistant();
        if (active === "read-aloud") stopReading();
        if (active === "speech-input") {
          stopDictation();
        }
        if (active === "dictionary") stopVocabulary();
        active = ""; host.hidden = true; updateDock(); root.querySelector(".rw-launcher")?.focus(); return;
      }
      if (action === "pause") {
        if (readingState) { window.speechSynthesis?.pause(); readingStatus("Read aloud paused."); }
        else status("Start reading before pausing.", true);
      }
      if (action === "resume") {
        if (window.speechSynthesis?.paused && readingSourceVersion === getReadingVersion()) { window.speechSynthesis.resume(); readingStatus("Read aloud resumed."); }
        else if (readingState && readingSourceVersion === getReadingVersion()) status(readingMessage);
        else {
          readingText = String(getPageText() || "").trim();
          if (readingText) playReading();
          else readingStatus("Select text or open a page with readable text first.", true);
        }
      }
      if (action === "stop" && !discardSelectedReading()) stopReading();
      if (action === "restart") {
        if (readingText) playReading();
        else readingStatus("Start reading before restarting.", true);
      }
      if (action === "dictation-toggle") {
        if (paused) startDictation(event.isTrusted === true);
        else if (!listening) startDictation(event.isTrusted === true);
      }
      if (action === "dictation-pause" && recognition && listening) {
        dictationWanted = false; paused = true; listening = false; starting = false;
        recognition.stop(); dictationStatus("Dictation paused.");
        if (active === "speech-input" && !host.hidden) render();
      }
      if (action === "dictation-stop" && recognition) {
        stopDictation(); dictationStatus("Microphone stopped.");
        if (active === "speech-input" && !host.hidden) render();
      }
      if (action === "retry-notes" && !notesReady) await loadNotes();
      if (action === "new-notebook" && notesReady && !notesBusy) {
        const label = host.querySelector("#rw-notebook-name").value.trim();
        if (!label) { status("Enter a notebook name first.", true); return; }
        notesCleanup = null;
        notebook = `named:${crypto.randomUUID()}`;
        noteDrafts.set(notebook, { text: "", label, base: "", dirty: true });
        await saveNote();
      }
      if (action === "save-notes") await saveNote();
      if (action === "clean-history" && notesReady && !notesBusy) prepareNotesCleanup(true);
      if (action === "delete-notebook" && notesReady && !notesBusy) prepareNotesCleanup(false);
      if (action === "confirm-cleanup") await cleanupNotes();
      if (action === "cancel-cleanup" && !notesBusy) {
        notesCleanup = null;
        notesMessage = "Cleanup cancelled. Saved versions and drafts are unchanged.";
        refreshNotesView();
      }
      if (action === "import-notes" && notesReady && !notesBusy) host.querySelector("#rw-import-file").click();
      if (action === "confirm-import") await restoreNotesImport();
      if (action === "cancel-import" && !notesBusy) {
        notesImport = null;
        notesMessage = "Import cancelled. Existing notes and drafts are unchanged.";
        refreshNotesView();
      }
      if (action === "export-notes" && notesReady) {
        const draft = getNoteDraft();
        const versions = sortedNotes(notebook);
        const ids = new Set(versions.map(record => record.id));
        const blob = new Blob([JSON.stringify({ format: "read-write-notebook", version: 1, label: draft.label,
          draft: draft.text, versions: versions.map(record => ({ ...record, parent: ids.has(record.parent) ? record.parent : "" })) }, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url; link.download = `${draft.label.replace(/[^a-z0-9_-]/gi, "_").slice(0, 80) || "notebook"}.json`;
        host.append(link); link.click(); link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        notesMessage = "Notebook export started, including the current draft and all saved versions.";
        if (blob.size > 5 * 1024 * 1024) notesMessage += " Warning: this backup exceeds the 5 MB import limit. Keep the file; this version cannot restore it directly.";
        status(notesMessage);
      }
      if (action === "copy-notes") {
        const text = host.querySelector("#rw-typing-notes")?.value || "";
        try {
          if (!navigator.clipboard?.writeText) throw new Error("unavailable");
          await navigator.clipboard.writeText(text);
          if (active === "typing-notes") status("Notes copied.");
        } catch { if (active === "typing-notes") status("Clipboard access is unavailable. Check browser clipboard permissions.", true); }
      }
      if (action === "lookup" || action === "lookup-base") {
        clearTimeout(vocabularyAutoTimer);
        const isAutomatic = automaticLookup;
        const isBase = action === "lookup-base";
        const field = host.querySelector("#rw-vocab-word");
        const selectedWord = isBase ? "" : activationLookupWord || selectedVocabularyWord(getSelectionForAction(button)) || vocabularySelection;
        const useSelection = selectedWord && (!vocabularyWordEdited || getSelectionVersion() !== vocabularyManualRevision);
        const originalWord = useSelection ? selectedWord : field?.value.trim() || "";
        if (useSelection) {
          vocabularyWordEdited = false;
          if (field) field.value = selectedWord;
        }
        const word = isBase ? button.dataset.word : originalWord;
        lookupWord = originalWord;
        if (!word) { status("Select or enter one word first.", true); return; }
        status("Looking up this word…");
        const resultArea = host.querySelector("[data-vocab-result]");
        resultArea.hidden = true; resultArea.replaceChildren();
        vocabularyResult = "";
        vocabularyMessage = "Looking up this word…";
        const requestId = ++lookupGeneration;
        const requestLanguage = language;
        try {
          const response = await chrome.runtime.sendMessage({
            type: "LOOKUP_DICTIONARY", word, language: requestLanguage,
            ...(isBase ? { source: "wiktionary", baseFormLookupId: button.dataset.lookupId } : {}),
          });
          if (requestId !== lookupGeneration || originalWord !== lookupWord.trim() || requestLanguage !== language) return;
          if (!response?.ok) {
            vocabularyMessage = `${isBase ? `Original word: “${originalWord}”. Base-form lookup: “${word}”. ` : ""}${response?.message || "The dictionary provider is unavailable. Try again later."}`;
            if (active === "dictionary") status(vocabularyMessage, true);
            return;
          }
          const result = response.result;
          vocabularyResult = `${isBase ? `<p>Original word: <strong>${esc(originalWord)}</strong>. Base-form lookup:</p>` : ""}<h3>${esc(result.word)}${result.phonetic ? ` <span>${esc(result.phonetic)}</span>` : ""}</h3><ol>${(result.definitions || []).map((item) => `<li>${item.partOfSpeech ? `<em>${esc(item.partOfSpeech)}</em> ` : ""}${esc(plainText(item.definition))}${item.example ? `<p>Example: “${esc(plainText(item.example))}”</p>` : ""}</li>`).join("")}</ol><p class="rw-ws-note">Source: ${esc(response.source?.providerName || "Dictionary provider")} · ${esc(response.source?.corpusName || "Source corpus")}</p>
            ${(result.baseForms || []).length ? `<p>Wiktionary identifies these base forms for “${esc(word)}”. Choose one to look it up; your original word stays above.</p><div class="rw-ws-buttons">${result.baseForms.map((base) => `<button type="button" data-ws="lookup-base" data-word="${esc(base)}" data-lookup-id="${esc(result.baseFormLookupId || "")}">Look up base form: ${esc(base)}</button>`).join("")}</div>` : ""}`;
          vocabularyMessage = isBase ? `Base-form definition for ${result.word}. Original word: ${originalWord}.` : `Definition found for ${result.word}.`;
          if (active === "dictionary") {
            const currentArea = host.querySelector("[data-vocab-result]");
            if (currentArea) {
              currentArea.hidden = false;
              currentArea.innerHTML = vocabularyResult;
              currentArea.scrollTop = 0;
              if (!isAutomatic) currentArea.focus({ preventScroll: true });
            }
            status(vocabularyMessage);
          }
        } catch {
          if (requestId === lookupGeneration) {
            vocabularyMessage = "The dictionary provider could not be reached. Check your connection and try again.";
            if (active === "dictionary") status(vocabularyMessage, true);
          }
        }
      }
      if (action === "save-word") {
        const word = host.querySelector("#rw-vocab-word")?.value.trim() || "";
        if (!word) { status("Select or enter a word first.", true); return; }
        try {
          const response = await chrome.runtime.sendMessage({ type: "SAVE_WORD", text: word, source: document.title || location.hostname });
          status(response?.ok ? (response.alreadySaved ? "That word is already saved." : "Word saved to Saved Words.") : response?.message || "Could not save this word.", !response?.ok);
        } catch { status("Could not save this word. Try again.", true); }
      }
      if (action === "ai-connect") {
        invalidateAssistant();
        try {
          const response = await chrome.runtime.sendMessage({ type: "OPEN_AI_CONNECTION" });
          assistantStatus(response?.ok ? "Connection settings opened. No text was sent." : "Could not open connection settings. No text was sent.", !response?.ok);
        } catch { assistantStatus("Could not open connection settings. Reload the extension and try again. No text was sent.", true); }
      }
      if (action === "ai-report") {
        const item = assistantResults[Number(button.dataset.index)];
        if (!item?.requestId || item.reporting || item.reported) return;
        item.reporting = true;
        assistantStatus("Reporting only the random result identifier, not your text or the AI reply…");
        try {
          const response = await chrome.runtime.sendMessage({ type: "AI_REPORT", requestId: item.requestId });
          item.reported = response?.ok === true;
          assistantStatus(item.reported ? "Concern reported without your text. Tell a trusted adult too; this is not an emergency service." : response?.message || "Could not report the concern. Tell a trusted adult or the service operator.", !item.reported);
        } catch { assistantStatus("Could not report the concern. Tell a trusted adult or the service operator.", true); }
        finally {
          item.reporting = false;
          if (active === "ai-assistant" && !host.hidden) render();
        }
      }
      if (action === "ai" && !assistantBusy) {
        const text = host.querySelector("#rw-ai-input")?.value || "";
        if (!text.trim() || text.length > 12000) {
          assistantStatus("Select or enter 1–12,000 characters first. Nothing was sent.", true); return;
        }
        assistantPending = { text, action: button.dataset.action };
        assistantStatus("Review the exact text and action. Nothing has been sent.");
        host.querySelector('[data-ws="ai-send"]')?.focus();
      }
      if (action === "ai-cancel") {
        invalidateAssistant();
        assistantStatus("Cancelled. Nothing was sent.");
        host.querySelector('[data-ws="ai"]')?.focus();
      }
      if (action === "ai-send") {
        if (assistantBusy || !assistantPending || assistantPending.text !== assistantOriginal) return;
        const request = assistantPending;
        invalidateAssistant();
        assistantBusy = true;
        assistantStatus("Sending your confirmed text to OpenAI…");
        try {
          const response = await chrome.runtime.sendMessage({
            type: "AI_ASSIST", text: request.text, action: request.action, consent: true,
          });
          if (!response?.ok || typeof response.result !== "string" || !response.result.trim()) {
            assistantStatus(response?.message || "No AI result was received. Confirm again to retry.", true);
          } else {
            assistantResults.push({ ...request, result: response.result, requestId: response.requestId });
            assistantStatus(`${request.action} complete. The original text has not changed.`);
          }
        } catch { assistantStatus("The extension connection was interrupted. The request may already have been sent. No result is available; confirm again to retry.", true); }
        finally {
          assistantBusy = false;
          if (active === "ai-assistant" && !host.hidden) {
            render();
            host.querySelector('[data-ws="ai"]')?.focus();
          }
        }
      }
    }
    host.addEventListener("click", handleClick);
    dock.addEventListener("click", handleClick);
    host.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        if (active === "dictionary") stopVocabulary();
        if (active === "read-aloud") stopReading();
        if (active === "speech-input") stopDictation();
        event.stopPropagation(); host.hidden = true; updateDock(); root.querySelector(".rw-launcher")?.focus();
      }
      if (event.key === "Enter" && event.target.id === "rw-vocab-word") {
        event.preventDefault(); host.querySelector("[data-ws=lookup]")?.click();
      }
    });
    window.speechSynthesis?.addEventListener?.("voiceschanged", () => {
      const select = host.querySelector("#rw-read-voice");
      if (!select) return;
      select.innerHTML = `<option value="">Default browser voice</option>${(window.speechSynthesis.getVoices() || []).map((voice) => `<option value="${esc(voice.voiceURI)}">${esc(voice.name)} (${esc(voice.lang)})</option>`).join("")}`;
      select.value = window.__rwSpeechVoice || "";
    });
    window.addEventListener("resize", updateDock);
    function captureVocabularySelection(text) {
      const word = selectedVocabularyWord(text);
      if (!word) return;
      vocabularySelection = word;
      if (active !== "dictionary") return;
      if (vocabularyWordEdited && getSelectionVersion() === vocabularyManualRevision) return;
      if (lookupWord === word) return;
      vocabularyWordEdited = false;
      lookupWord = word;
      invalidateVocabulary("Selected word ready. Searching automatically…");
      const field = host.querySelector("#rw-vocab-word");
      if (field) field.value = word;
      status(vocabularyMessage);
      clearTimeout(vocabularyAutoTimer);
      if (!host.hidden) {
        const activation = vocabularyActivation;
        vocabularyAutoTimer = setTimeout(() => {
          if (active !== "dictionary" || host.hidden || activation !== vocabularyActivation
            || vocabularyWordEdited || lookupWord !== word) return;
          activationLookupWord = word;
          automaticLookup = true;
          try { host.querySelector('[data-ws="lookup"]')?.click(); }
          finally { activationLookupWord = ""; automaticLookup = false; }
        }, 350);
      }
    }
    return { activate, getStates, captureVocabularySelection, stopReading, clearReadingSource,
      get highlightOpen() { return active === "highlight" && !host.hidden; },
      get active() { return active; }, show() { if (active) { host.hidden = false; updateDock(); } } };
  }

  window.ReadWriteFloatingTools = { create: createFloatingTools };
})();
