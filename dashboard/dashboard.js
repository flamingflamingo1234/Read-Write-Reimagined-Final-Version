const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
if (globalThis.ReadWriteFeatures?.aiAssistantEnabled === true) $$("[data-ai-only]").forEach(element => { element.hidden = false; });
let activePage = "home";
let currentContext = null;
let speechText = "";
let speechUtterance = null;
let recognition = null;
let wantsDictation = false;
let dictationPaused = false;
let predictionEnabled = true;
let checkIssues = [];
let dismissedIssues = new Set();
let outputToCopy = "";
let currentOutputKind = "";
let dictionaryLookupSequence = 0;

async function getLocal(keys) {
  return chrome.storage.local.get(keys);
}

async function setLocal(values) {
  return chrome.storage.local.set(values);
}

async function logActivity(label, detail = "") {
  await chrome.runtime.sendMessage({ type: "SAVE_ACTIVITY", label, detail });
  renderActivity();
}

function showPage(name) {
  const page = document.getElementById(`page-${name}`) ? name : "home";
  activePage = page;
  $$(".page").forEach((node) => node.classList.toggle("active", node.id === `page-${page}`));
  $$(".nav-link").forEach((node) => {
    const selected = node.dataset.page === page;
    node.classList.toggle("active", selected);
    if (selected) node.setAttribute("aria-current", "page");
    else node.removeAttribute("aria-current");
  });
  document.title = `${page === "saved-words" ? "Saved Words" : page[0].toUpperCase() + page.slice(1)} · Read&Write`;
  if (page === "saved-words") renderSavedWords();
  if (page === "highlights") renderHighlights();
  $("#main").focus({ preventScroll: true });
}

function applyAccessibilityPreferences(prefs = {}) {
  const defaults = { font: "system-ui, sans-serif", textSize: 16, lineSpacing: 1.6, letterSpacing: 0, wordSpacing: 0, highContrast: false };
  const value = { ...defaults, ...prefs };
  const allowedFonts = [defaults.font, "Arial, sans-serif", "Verdana, sans-serif", "Georgia, serif"];
  if (!allowedFonts.includes(value.font)) value.font = defaults.font;
  $("#access-font").value = value.font;
  $("#access-text-size").value = String(value.textSize);
  $("#access-line-spacing").value = String(value.lineSpacing);
  $("#access-letter-spacing").value = String(value.letterSpacing);
  $("#access-word-spacing").value = String(value.wordSpacing);
  $("#access-contrast").checked = value.highContrast === true;
  document.documentElement.style.setProperty("--reading-font", value.font);
  document.documentElement.style.setProperty("--reading-size", `${value.textSize}px`);
  document.documentElement.style.setProperty("--reading-line", value.lineSpacing);
  document.documentElement.style.setProperty("--reading-letter", `${value.letterSpacing}em`);
  document.documentElement.style.setProperty("--reading-word", `${value.wordSpacing}em`);
  document.documentElement.classList.toggle("high-contrast", value.highContrast === true);
  $("#text-size-value").textContent = `${value.textSize}px`;
  $("#line-spacing-value").textContent = Number(value.lineSpacing).toFixed(1);
  $("#letter-spacing-value").textContent = Number(value.letterSpacing).toFixed(2);
  $("#word-spacing-value").textContent = Number(value.wordSpacing).toFixed(2);
}

function readAccessibilityControls() {
  return {
    font: $("#access-font").value,
    textSize: Number($("#access-text-size").value),
    lineSpacing: Number($("#access-line-spacing").value),
    letterSpacing: Number($("#access-letter-spacing").value),
    wordSpacing: Number($("#access-word-spacing").value),
    highContrast: $("#access-contrast").checked,
  };
}

async function loadContext() {
  const params = new URLSearchParams(location.search);
  const launch = params.get("launch");
  const key = launch && /^[\da-f-]{36}$/i.test(launch) ? `dashboardContext:${launch}` : null;
  const records = key ? await chrome.storage.session.get(key) : {};
  // A direct dashboard visit must never borrow another tab's context.
  currentContext = records[key] || null;
  const destination = params.get("page");
  const focusTool = params.get("tool") || currentContext?.tool || "";
  if (currentContext?.text) {
    if (destination === "reading" || destination === "studying" || currentContext.tool === "explain") {
      $("#passage-text").value = currentContext.text;
      $("#source-title").textContent = currentContext.pageTitle || "Passage from your open webpage";
      $("#study-passage").value = currentContext.text;
      $("#study-source").textContent = currentContext.pageTitle || "Passage from your open webpage";
    }
    if (destination === "writing" || ["simplify", "summarize", "key-sentences", "speech-input", "word-prediction", "check-it"].includes(currentContext.tool)) {
      $("#writing-input").value = currentContext.text;
    }
  }
  if (destination === "dictionary" && currentContext?.selectedText) {
    $("#dictionary-word").value = currentContext.selectedText;
    $("#dictionary-status").textContent = "Selected word ready. Choose Look up to send only this word to the dictionary provider.";
  }
  if (destination === "dictionary" && !currentContext?.selectedText) {
    $("#dictionary-status").textContent = "No word selected. Select one word on a webpage or enter a word above.";
  }
  const { dictionaryLanguage = "en" } = await getLocal("dictionaryLanguage");
  $("#dictionary-language").value = ReadWriteDictionaryProvider.getLanguage(dictionaryLanguage) ? dictionaryLanguage : "en";
  updateDictionarySourceInfo();
  showPage(destination || "home");
  if (destination === "writing" || ["speech-input", "word-prediction", "check-it"].includes(focusTool)) {
    const focusTarget = {
      "speech-input": "#speech-start",
      "word-prediction": "#prediction-toggle",
      "check-it": "#check-it",
    }[focusTool];
    if (focusTarget) $(focusTarget).focus({ preventScroll: false });
    if (focusTool === "check-it") runCheckIt();
  }
}

function readingRate() {
  return Math.min(2, Math.max(0.5, Number($("#speech-speed").value) || 1));
}

function setReadingStatus(message) {
  $("#reading-audio-status").textContent = message;
}

function populateSpeechVoices() {
  const select = $("#speech-voice");
  if (!("speechSynthesis" in window) || !select) return;
  const selected = select.value || "";
  const voices = window.speechSynthesis.getVoices();
  select.replaceChildren(new Option("Default browser voice", ""));
  voices.forEach((voice) => {
    const option = new Option(`${voice.name}${voice.lang ? ` (${voice.lang})` : ""}`, voice.voiceURI);
    select.add(option);
  });
  const { speechVoice = "" } = window.__readWritePreferences || {};
  select.value = voices.some((voice) => voice.voiceURI === selected)
    ? selected
    : voices.some((voice) => voice.voiceURI === speechVoice) ? speechVoice : "";
}

function startPassageReading(text = $("#passage-text").value) {
  const passage = text.trim();
  if (!passage) {
    setReadingStatus("Add a passage before starting read aloud.");
    return;
  }
  if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
    setReadingStatus("Read aloud is not supported in this browser.");
    return;
  }
  window.speechSynthesis.cancel();
  speechText = passage.slice(0, 12000);
  speechUtterance = new SpeechSynthesisUtterance(speechText);
  speechUtterance.rate = readingRate();
  const voices = window.speechSynthesis.getVoices();
  const chosen = voices.find((voice) => voice.voiceURI === $("#speech-voice").value);
  if (chosen) speechUtterance.voice = chosen;
  const voiceNotice = $("#speech-voice").value && !chosen ? "Saved voice is unavailable; using the browser default. " : "";
  speechUtterance.onstart = () => setReadingStatus(`${voiceNotice}Reading this passage.`);
  speechUtterance.onboundary = (event) => {
    if (typeof event.charIndex !== "number") return;
    const sentenceNumber = (speechText.slice(0, event.charIndex).match(/[.!?]+/g) || []).length + 1;
    setReadingStatus(`Reading passage · sentence ${sentenceNumber}`);
  };
  speechUtterance.onend = () => setReadingStatus("Read aloud finished.");
  speechUtterance.onerror = (event) => {
    if (event.error !== "canceled" && event.error !== "interrupted") {
      setReadingStatus("The browser could not finish reading this passage.");
    }
  };
  window.speechSynthesis.speak(speechUtterance);
  setReadingStatus("Starting read aloud.");
}

function pausePassageReading() {
  if (!("speechSynthesis" in window) || !speechText) {
    setReadingStatus("Start reading a passage first.");
    return;
  }
  window.speechSynthesis.pause();
  setReadingStatus("Read aloud paused.");
}

function resumePassageReading() {
  if (!("speechSynthesis" in window) || !speechText) {
    setReadingStatus("Start reading a passage first.");
    return;
  }
  window.speechSynthesis.resume();
  setReadingStatus("Read aloud resumed.");
}

function stopPassageReading() {
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  setReadingStatus("Read aloud stopped.");
}

function startRecognition() {
  if (!recognition) return;
  try {
    recognition.start();
    $("#speech-status").textContent = "Starting microphone. Your browser may ask for permission.";
  } catch {
    $("#speech-status").textContent = "Speech recognition is already starting. Try again in a moment.";
  }
}

function updateDictationButtons(listening = false) {
  $("#speech-start").disabled = wantsDictation || !recognition;
  $("#speech-pause").disabled = !listening || dictationPaused;
  $("#speech-resume").disabled = !wantsDictation || !dictationPaused;
  $("#speech-stop").disabled = !wantsDictation;
}

function insertDictatedText(transcript) {
  const field = $("#writing-input");
  const start = field.selectionStart;
  const end = field.selectionEnd;
  const before = field.value.slice(0, start);
  const after = field.value.slice(end);
  const prefix = before && !/\s$/.test(before) ? " " : "";
  const suffix = after && !/^\s/.test(after) ? " " : "";
  const insertion = `${prefix}${transcript.trim()}${suffix}`;
  field.setRangeText(insertion, start, end, "end");
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

function setupSpeechRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    $("#speech-start").disabled = true;
    $("#speech-status").textContent = "Speech recognition is not supported here. Try a current version of Chrome.";
    return;
  }
  recognition = new SpeechRecognition();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = navigator.language || "en-US";
  recognition.onstart = () => {
    $("#speech-status").textContent = "Listening. Dictated words will be inserted at the writing cursor.";
    updateDictationButtons(true);
  };
  recognition.onresult = (event) => {
    let interim = "";
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const result = event.results[index];
      if (result.isFinal) insertDictatedText(result[0].transcript);
      else interim += result[0].transcript;
    }
    if (interim) $("#speech-status").textContent = `Listening: ${interim}`;
  };
  recognition.onerror = (event) => {
    if (event.error === "not-allowed" || event.error === "service-not-allowed") {
      wantsDictation = false;
      dictationPaused = false;
      $("#speech-status").textContent = "Microphone or speech recognition permission was denied.";
    } else if (event.error === "no-speech") {
      $("#speech-status").textContent = "No speech detected yet. Keep speaking or stop dictation.";
    } else {
      $("#speech-status").textContent = `Speech recognition stopped: ${event.error}.`;
    }
    updateDictationButtons(false);
  };
  recognition.onend = () => {
    if (wantsDictation && !dictationPaused) {
      window.setTimeout(startRecognition, 120);
      return;
    }
    updateDictationButtons(false);
    if (!wantsDictation && !dictationPaused) $("#speech-status").textContent = "Dictation stopped.";
  };
}

function renderPredictions() {
  const list = $("#prediction-list");
  const field = $("#writing-input");
  if (!predictionEnabled) {
    list.hidden = true;
    list.replaceChildren();
    $("#prediction-status").textContent = "Word Prediction is off.";
    return;
  }
  const suggestions = ReadWriteWritingTools.predict(field.value.slice(0, field.selectionStart));
  const mode = ReadWriteWritingTools.predictionKind(field.value.slice(0, field.selectionStart));
  list.replaceChildren();
  list.hidden = suggestions.length === 0;
  $("#prediction-status").textContent = suggestions.length
    ? `${suggestions.length} local suggestion${suggestions.length === 1 ? "" : "s"} available.`
    : "No local suggestion for this text yet.";
  suggestions.forEach((word, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "suggestion-button";
    button.dataset.word = word;
    button.dataset.mode = mode;
    button.setAttribute("aria-label", `Insert suggestion ${index + 1}: ${word}`);
    button.textContent = `${index + 1}. ${word}`;
    list.append(button);
  });
}

function insertPrediction(word, mode = "next-word") {
  const field = $("#writing-input");
  const start = field.selectionStart;
  const end = field.selectionEnd;
  const before = field.value.slice(0, start);
  const after = field.value.slice(end);
  const partial = mode === "completion" && start === end ? before.match(/[\p{L}'’-]+$/u)?.[0] || "" : "";
  const insertionStart = start - partial.length;
  const replacement = `${partial ? "" : before && !/\s$/.test(before) ? " " : ""}${word} `;
  field.setRangeText(replacement, insertionStart, end, "end");
  field.focus();
  field.dispatchEvent(new Event("input", { bubbles: true }));
}

function renderHighlightedText(text, issues) {
  const valid = issues
    .sort((a, b) => a.start - b.start || a.end - b.end);
  let cursor = 0;
  let html = "";
  valid.forEach((issue) => {
    if (issue.start < cursor) return;
    html += escapeHtml(text.slice(cursor, issue.start));
    if (issue.start === issue.end) {
      html += '<mark aria-label="Suggested insertion point">[insert here]</mark>';
      cursor = issue.start;
      return;
    }
    html += `<mark>${escapeHtml(text.slice(issue.start, issue.end))}</mark>`;
    cursor = issue.end;
  });
  html += escapeHtml(text.slice(cursor));
  return html || "Your writing will appear here with detected issues highlighted.";
}

function renderCheckResults() {
  const fieldText = $("#writing-input").value;
  const remaining = checkIssues.filter((issue) => !dismissedIssues.has(issue.id));
  $("#check-preview").innerHTML = renderHighlightedText(fieldText, remaining);
  const result = $("#check-results");
  if (!remaining.length) {
    result.innerHTML = `<p class="muted">${fieldText.trim() ? "No issues from this local rule set were found." : "Add text, then choose Check It."}</p>`;
    return;
  }
  result.innerHTML = remaining.map((issue) => `
    <article class="check-issue">
      <div class="check-issue-heading"><strong>${escapeHtml(issue.category)}</strong></div>
      <p>${escapeHtml(issue.explanation)}</p>
      <p>Change <strong>${escapeHtml(issue.original || "end of text")}</strong> to <span class="suggestion-text">${escapeHtml(issue.replacement)}</span></p>
      <div class="button-row">
        <button class="secondary-button" type="button" data-check-action="apply" data-issue="${escapeHtml(issue.id)}">Apply suggestion</button>
        <button class="text-button" type="button" data-check-action="dismiss" data-issue="${escapeHtml(issue.id)}">Dismiss</button>
      </div>
    </article>`).join("");
}

function runCheckIt() {
  checkIssues = ReadWriteWritingTools.check($("#writing-input").value);
  dismissedIssues = new Set();
  $("#check-panel").hidden = false;
  $("#check-status").textContent = checkIssues.length
    ? `${checkIssues.length} suggestion${checkIssues.length === 1 ? "" : "s"} to review. Nothing changes until you apply one.`
    : "No issues from this local rule set were found.";
  renderCheckResults();
}

async function renderActivity() {
  const { recentActivity = [] } = await getLocal("recentActivity");
  const list = $("#activity-list");
  if (!recentActivity.length) {
    list.innerHTML = '<p class="muted">Your saved notes and study activity will appear here.</p>';
    return;
  }
  list.innerHTML = recentActivity.slice(0, 4).map((item) => `
    <div class="activity-item"><strong>${escapeHtml(item.label)}</strong>
      <span>${escapeHtml(item.detail || new Date(item.createdAt).toLocaleString())}</span></div>
  `).join("");
}

async function renderSavedWords() {
  const { savedWords = [] } = await getLocal("savedWords");
  const list = $("#saved-word-list");
  const query = $("#saved-word-search").value.trim().toLowerCase();
  const filtered = savedWords.filter((word) =>
    [word.text, word.source, word.note, word.collection].some((value) => String(value || "").toLowerCase().includes(query)),
  );
  if (!savedWords.length) {
    list.innerHTML = '<article class="empty-card"><h2>Your word collection starts here.</h2><p>On a webpage, select a word or phrase and choose <strong>Vocabulary</strong> from the floating toolbar.</p><p class="muted">Dictionary definitions are available on request and are not saved with your collection.</p></article>';
    return;
  }
  if (!filtered.length) {
    list.innerHTML = '<article class="empty-card"><h2>No matching words.</h2><p>Try another search.</p></article>';
    return;
  }
  list.innerHTML = filtered.map((word) => `
    <article class="word-card">
      <div class="word-card-content">
        <h2>${escapeHtml(word.text)}</h2>
        <p>${escapeHtml(word.source || "Saved from a webpage")} · ${new Date(word.savedAt).toLocaleDateString()}</p>
        <p class="muted">Definitions are fetched only when you request them and are not stored with this word.</p>
        <label class="word-field">My note<textarea class="word-note" data-word-id="${escapeHtml(word.id)}" rows="2">${escapeHtml(word.note || "")}</textarea></label>
        <label class="word-field">Collection<input class="word-collection" data-word-id="${escapeHtml(word.id)}" value="${escapeHtml(word.collection || "General")}"></label>
        <div class="button-row">
          <button class="secondary-button" type="button" data-word-action="lookup" data-id="${escapeHtml(word.id)}">Look up definition</button>
          <button class="secondary-button" type="button" data-word-action="save" data-id="${escapeHtml(word.id)}">Save note</button>
          <button class="text-button remove-word" type="button" data-word-action="remove" data-id="${escapeHtml(word.id)}" aria-label="Remove ${escapeHtml(word.text)}">Remove</button>
        </div>
      </div>
    </article>
  `).join("");
}

function dictionaryText(value) {
  const template = document.createElement("template");
  template.innerHTML = String(value || "");
  return template.content.textContent || "";
}

async function lookupDictionaryWord(rawWord = $("#dictionary-word").value, originalWord = "", source = "", baseFormLookupId = "") {
  const word = String(rawWord || "").trim();
  const language = $("#dictionary-language").value;
  const status = $("#dictionary-status");
  const result = $("#dictionary-result");
  const requestId = ++dictionaryLookupSequence;
  result.replaceChildren();
  if (!word) {
    status.textContent = "No word selected. Select one word on a webpage or enter a word above.";
    return;
  }
  status.textContent = "Looking up this word…";
  try {
    const response = await chrome.runtime.sendMessage({ type: "LOOKUP_DICTIONARY", word, language, source, baseFormLookupId });
    if (requestId !== dictionaryLookupSequence) return;
    if (!response?.ok) {
      status.textContent = `${originalWord ? `Original word: “${originalWord}”. Base-form lookup: “${word}”. ` : ""}${response?.message || "The dictionary provider is unavailable. Try again later."}`;
      return;
    }
    status.textContent = originalWord
      ? `Base-form definitions for ${response.result.word}. Original word: ${originalWord}.`
      : `Definitions for ${response.result.word}`;
    const resultData = response.result;
    result.innerHTML = `
      <article class="dictionary-entry">
        ${originalWord ? `<p>Original word: <strong>${escapeHtml(originalWord)}</strong>. Base-form lookup:</p>` : ""}
        <h2>${escapeHtml(resultData.word)}</h2>
        ${resultData.phonetic ? `<p class="muted dictionary-phonetic">${escapeHtml(resultData.phonetic)}</p>` : ""}
        <ol class="dictionary-definitions">${resultData.definitions.map((item) => `
          <li>
            ${item.partOfSpeech ? `<span class="dictionary-part-of-speech">${escapeHtml(item.partOfSpeech)}</span>` : ""}
            <p>${escapeHtml(dictionaryText(item.definition))}</p>
            ${item.example ? `<p class="muted dictionary-example">Example: “${escapeHtml(dictionaryText(item.example))}”</p>` : ""}
          </li>`).join("")}</ol>
        <p class="fine-print">Source: <a href="${escapeHtml(response.source?.providerUrl || "#")}" target="_blank" rel="noopener noreferrer">${escapeHtml(response.source?.providerName || "Dictionary provider")}</a> · <a href="${escapeHtml(response.source?.corpusUrl || "#")}" target="_blank" rel="noopener noreferrer">${escapeHtml(response.source?.corpusName || "Source corpus")}</a></p>
        ${(resultData.baseForms || []).length ? `<p>Wiktionary identifies these base forms for “${escapeHtml(word)}”. Choose one to send that base form to Wiktionary; your original word stays above.</p><div class="button-row">${resultData.baseForms.map((base) => `<button type="button" class="secondary-button" data-base-word="${escapeHtml(base)}" data-original-word="${escapeHtml(originalWord || word)}" data-lookup-id="${escapeHtml(resultData.baseFormLookupId || "")}">Look up base form: ${escapeHtml(base)}</button>`).join("")}</div>` : ""}
      </article>`;
  } catch {
    if (requestId === dictionaryLookupSequence) {
      status.textContent = "The dictionary provider is unavailable. Check your connection and try again.";
    }
  }
}

function updateDictionarySourceInfo() {
  const language = ReadWriteDictionaryProvider.getLanguage($("#dictionary-language").value);
  const info = $("#dictionary-source-info");
  if (!language) {
    info.textContent = "That dictionary language is not supported. Choose one of the listed languages.";
    return;
  }
  info.innerHTML = `${escapeHtml(ReadWriteDictionaryProvider.DEFINITION_LANGUAGE_NOTE)} Source for ${escapeHtml(language.label)} words: <a href="${escapeHtml(language.providerUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(language.providerName)}</a>; entries from <a href="${escapeHtml(language.corpusUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(language.corpusName)}</a>. English word forms may also be checked in Wiktionary. Base forms are sent to Wiktionary only when you choose their lookup.`;
}

async function renderHighlights() {
  const { collectedHighlights = [] } = await getLocal("collectedHighlights");
  const query = $("#highlight-search").value.trim().toLowerCase();
  const filtered = collectedHighlights.filter((item) =>
    [item.text, item.source, item.pageUrl].some((value) => String(value || "").toLowerCase().includes(query)),
  );
  const list = $("#highlight-list");
  if (!filtered.length) {
    list.innerHTML = `<article class="empty-card"><h2>${collectedHighlights.length ? "No matching highlights." : "No highlights collected yet."}</h2><p>Select text on a webpage and choose Collect Highlights from the floating toolbar.</p></article>`;
    return;
  }
  list.innerHTML = filtered.map((item) => {
    let sourceLink = escapeHtml(item.source || "Webpage");
    try {
      const url = new URL(item.pageUrl);
      if (["http:", "https:"].includes(url.protocol)) {
        sourceLink = `<a href="${escapeHtml(url.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.source || url.hostname)}</a>`;
      }
    } catch { /* keep the source as plain text */ }
    return `<article class="word-card highlight-card">
      <div class="word-card-content">
        <span class="highlight-color-tag ${escapeHtml(item.color)}">${escapeHtml(item.color)}</span>
        <blockquote>${escapeHtml(item.text)}</blockquote>
        <p>${sourceLink} · ${new Date(item.collectedAt).toLocaleDateString()}</p>
        <div class="button-row">
          <button class="secondary-button" type="button" data-highlight-action="copy" data-id="${escapeHtml(item.id)}">Copy</button>
          <label class="highlight-recolor-label">Color
            <select data-highlight-color="${escapeHtml(item.id)}" aria-label="Change highlight color">
              ${["yellow", "blue", "pink", "green"].map((color) => `<option value="${color}" ${item.color === color ? "selected" : ""}>${color}</option>`).join("")}
            </select>
          </label>
          <button class="secondary-button" type="button" data-highlight-action="recolor" data-id="${escapeHtml(item.id)}">Save color</button>
          <button class="text-button" type="button" data-highlight-action="remove" data-id="${escapeHtml(item.id)}">Remove</button>
        </div>
      </div>
    </article>`;
  }).join("");
}

function safeCsvCell(value) {
  let text = String(value ?? "");
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function downloadCsv(filename, rows) {
  const csv = rows.map((row) => row.map(safeCsvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

$$("[data-page]").forEach((button) => button.addEventListener("click", () => showPage(button.dataset.page)));
$$(".nav-link").forEach((button) => button.addEventListener("click", () => showPage(button.dataset.page)));

$("#tool-search").addEventListener("input", (event) => {
  const query = event.target.value.trim().toLowerCase();
  const cards = $$(".feature-card");
  cards.forEach((card) => { card.hidden = query && !card.textContent.toLowerCase().includes(query); });
  $("#search-empty").hidden = !query || cards.some((card) => !card.hidden);
});

$("#saved-word-search").addEventListener("input", renderSavedWords);
$("#export-words").addEventListener("click", async () => {
  const { savedWords = [] } = await getLocal("savedWords");
  downloadCsv("read-write-saved-words.csv", [
    ["Word", "Collection", "Note", "Source", "Saved"],
    ...savedWords.map((word) => [word.text, word.collection || "General", word.note || "", word.source || "", word.savedAt || ""]),
  ]);
});
$("#saved-word-list").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-word-action]");
  if (!button) return;
  const { savedWords = [] } = await getLocal("savedWords");
  if (button.dataset.wordAction === "lookup") {
    const word = savedWords.find((item) => item.id === button.dataset.id);
    if (!word) return;
    showPage("dictionary");
    $("#dictionary-word").value = word.text;
    $("#dictionary-result").replaceChildren();
    $("#dictionary-status").textContent = "Word ready. Choose Look up to send only this word to the dictionary provider.";
    return;
  }
  if (button.dataset.wordAction === "remove") {
    await setLocal({ savedWords: savedWords.filter((word) => word.id !== button.dataset.id) });
    $("#saved-word-status").textContent = "Word removed.";
  } else {
    const card = button.closest(".word-card");
    const updated = savedWords.map((word) => word.id === button.dataset.id
      ? { ...word, note: card.querySelector(".word-note").value, collection: card.querySelector(".word-collection").value.trim() || "General" }
      : word);
    await setLocal({ savedWords: updated });
    $("#saved-word-status").textContent = "Note and collection saved.";
  }
  renderSavedWords();
});
$("#highlight-search").addEventListener("input", renderHighlights);
$("#export-highlights").addEventListener("click", async () => {
  const { collectedHighlights = [] } = await getLocal("collectedHighlights");
  downloadCsv("read-write-collected-highlights.csv", [
    ["Highlight", "Color", "Source", "URL", "Collected"],
    ...collectedHighlights.map((item) => [item.text, item.color, item.source, item.pageUrl, item.collectedAt]),
  ]);
});
$("#highlight-list").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-highlight-action]");
  if (!button) return;
  const { collectedHighlights = [] } = await getLocal("collectedHighlights");
  const item = collectedHighlights.find((entry) => entry.id === button.dataset.id);
  if (!item) return;
  if (button.dataset.highlightAction === "copy") {
    await navigator.clipboard.writeText(item.text);
    $("#highlight-status").textContent = "Highlight copied.";
    return;
  }
  if (button.dataset.highlightAction === "recolor") {
    const color = button.closest(".word-card").querySelector("[data-highlight-color]").value;
    const response = await chrome.runtime.sendMessage({ type: "UPDATE_HIGHLIGHT", id: item.id, color });
    $("#highlight-status").textContent = response?.ok ? "Highlight color updated." : response?.message || "Could not change color.";
    renderHighlights();
    return;
  }
  const response = await chrome.runtime.sendMessage({ type: "REMOVE_HIGHLIGHT", id: item.id });
  $("#highlight-status").textContent = response?.ok ? "Highlight removed." : "Could not remove this highlight.";
  renderHighlights();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    $("#tool-search").focus();
  }
});

$("#read-current").addEventListener("click", () => startPassageReading());
$("#pause-reading").addEventListener("click", pausePassageReading);
$("#resume-reading").addEventListener("click", resumePassageReading);
$("#stop-reading").addEventListener("click", stopPassageReading);
$("#restart-reading").addEventListener("click", () => startPassageReading(speechText || $("#passage-text").value));
$("#read-source").addEventListener("click", async () => {
  const response = await chrome.runtime.sendMessage({ type: "RUN_ON_SOURCE", command: "READ_ALOUD" });
  setReadingStatus(response?.ok ? "Reading selected text or the source webpage." : response?.message || "Open a tool from a webpage first.");
});

$("#speech-start").addEventListener("click", () => {
  wantsDictation = true;
  dictationPaused = false;
  startRecognition();
});
$("#speech-pause").addEventListener("click", () => {
  if (!recognition || !wantsDictation) return;
  dictationPaused = true;
  recognition.stop();
  $("#speech-status").textContent = "Dictation paused.";
  updateDictationButtons(false);
});
$("#speech-resume").addEventListener("click", () => {
  if (!recognition || !wantsDictation) return;
  dictationPaused = false;
  $("#speech-status").textContent = "Resuming dictation.";
  startRecognition();
});
$("#speech-stop").addEventListener("click", () => {
  wantsDictation = false;
  dictationPaused = false;
  recognition?.stop();
  $("#speech-status").textContent = "Stopping dictation.";
  updateDictationButtons(false);
});

$("#prediction-toggle").addEventListener("click", async () => {
  predictionEnabled = !predictionEnabled;
  await setLocal({ wordPredictionEnabled: predictionEnabled });
  $("#prediction-toggle").textContent = predictionEnabled ? "Turn off" : "Turn on";
  $("#prediction-toggle").setAttribute("aria-pressed", String(predictionEnabled));
  renderPredictions();
});
$("#prediction-list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-word]");
  if (button) insertPrediction(button.dataset.word, button.dataset.mode);
});
$("#writing-input").addEventListener("input", () => {
  renderPredictions();
  if (!$("#check-panel").hidden) runCheckIt();
});
$("#writing-input").addEventListener("keyup", renderPredictions);
$("#writing-input").addEventListener("click", renderPredictions);
$("#writing-input").addEventListener("keydown", (event) => {
  const visible = [...$("#prediction-list").querySelectorAll("[data-word]")];
  const index = event.key === "1" ? 0 : event.key === "2" ? 1 : event.key === "3" ? 2 : -1;
  if ((event.altKey && index >= 0) || (event.ctrlKey && event.key === "ArrowRight")) {
    const suggestion = visible[event.ctrlKey ? 0 : index];
    if (suggestion) {
      event.preventDefault();
      insertPrediction(suggestion.dataset.word, suggestion.dataset.mode);
    }
  }
});

$("#simplify-text").addEventListener("click", async () => {
  const input = $("#writing-input").value;
  if (!input.trim()) {
    $("#writing-output").textContent = "Add some text first.";
    return;
  }
  const result = ReadWriteWritingTools.simplify(input);
  currentOutputKind = "simplify";
  outputToCopy = result;
  $("#writing-output").textContent = result;
  $("#original-output").textContent = input;
  $("#original-comparison").hidden = true;
  $("#compare-original").hidden = false;
  $("#compare-original").textContent = "Compare with original";
  $("#key-sentence-preview").hidden = true;
  $("#output-type").textContent = "Local phrase and vocabulary changes · Beta";
  await logActivity("Tried local simplification");
});

$("#summarize-text").addEventListener("click", async () => {
  const input = $("#writing-input").value;
  if (!input.trim()) {
    $("#writing-output").textContent = "Add some text first.";
    return;
  }
  const results = ReadWriteWritingTools.keySentences(input);
  currentOutputKind = "key-sentences";
  outputToCopy = results.map((item) => item.sentence).join("\n");
  $("#writing-output").innerHTML = `<ol class="key-sentence-list">${results.map((item) => `
    <li><p>${escapeHtml(item.sentence)}</p><small>${escapeHtml(item.reason)}</small>
      <button class="text-button copy-sentence" type="button" data-sentence="${escapeHtml(item.sentence)}">Copy sentence</button>
    </li>`).join("")}</ol><p class="fine-print">Local word-frequency estimate only; it may miss context or supporting details.</p>`;
  $("#original-comparison").hidden = true;
  $("#compare-original").hidden = true;
  $("#key-sentence-preview").innerHTML = highlightKeySentencePassage(input, results);
  $("#key-sentence-preview").hidden = false;
  $("#output-type").textContent = "Estimated key sentences · Beta";
  await logActivity("Found estimated key sentences");
});

function highlightKeySentencePassage(text, items) {
  const ranges = [];
  items.forEach(({ sentence }) => {
    const pattern = sentence.split(/\s+/).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
    const match = new RegExp(pattern, "i").exec(text);
    if (match) ranges.push({ start: match.index, end: match.index + match[0].length });
  });
  ranges.sort((a, b) => a.start - b.start);
  let position = 0;
  let html = "";
  ranges.forEach((range) => {
    if (range.start < position) return;
    html += `${escapeHtml(text.slice(position, range.start))}<mark>${escapeHtml(text.slice(range.start, range.end))}</mark>`;
    position = range.end;
  });
  return html + escapeHtml(text.slice(position));
}

$("#compare-original").addEventListener("click", () => {
  const comparison = $("#original-comparison");
  comparison.hidden = !comparison.hidden;
  $("#compare-original").textContent = comparison.hidden ? "Compare with original" : "Hide original";
});

$("#copy-output").addEventListener("click", async () => {
  if (!outputToCopy) {
    $("#output-type").textContent = "Create a result before copying";
    return;
  }
  try {
    await navigator.clipboard.writeText(outputToCopy);
    $("#output-type").textContent = "Copied";
  } catch {
    $("#output-type").textContent = "Clipboard access is unavailable";
  }
});

$("#writing-output").addEventListener("click", async (event) => {
  const button = event.target.closest(".copy-sentence");
  if (!button) return;
  try {
    await navigator.clipboard.writeText(button.dataset.sentence);
    $("#output-type").textContent = "Sentence copied";
  } catch {
    $("#output-type").textContent = "Clipboard access is unavailable";
  }
});

$("#check-it").addEventListener("click", async () => {
  runCheckIt();
  await logActivity("Checked writing with local rules");
});
$("#check-results").addEventListener("click", (event) => {
  const button = event.target.closest("[data-check-action]");
  if (!button) return;
  const issue = checkIssues.find((item) => item.id === button.dataset.issue);
  if (!issue) return;
  if (button.dataset.checkAction === "dismiss") {
    dismissedIssues.add(issue.id);
    $("#check-status").textContent = "Suggestion dismissed. Your text was not changed.";
    renderCheckResults();
    return;
  }
  const field = $("#writing-input");
  if (field.value.slice(issue.start, issue.end) !== issue.original) {
    $("#check-status").textContent = "The text changed. Run Check It again before applying this suggestion.";
    runCheckIt();
    return;
  }
  field.setRangeText(issue.replacement, issue.start, issue.end, "end");
  field.dispatchEvent(new Event("input", { bubbles: true }));
  runCheckIt();
  $("#check-status").textContent = "Suggestion applied. Review the updated text.";
});

$("#save-notes").addEventListener("click", async () => {
  const text = $("#passage-text").value.trim();
  const notes = $("#passage-notes").value.trim();
  if (!text || !notes) {
    $("#reading-status").textContent = "Add a passage and your notes before saving.";
    return;
  }
  const { savedNotes = [] } = await getLocal("savedNotes");
  const note = {
    id: crypto.randomUUID(),
    title: currentContext?.pageTitle || "Reading notes",
    passage: text,
    notes,
    createdAt: new Date().toISOString(),
  };
  await setLocal({ savedNotes: [note, ...savedNotes].slice(0, 30) });
  await logActivity("Saved reading notes", note.title);
  $("#reading-status").textContent = "Your notes are saved in this browser.";
});

$("#make-question").addEventListener("click", () => {
  const passage = $("#study-passage").value.trim();
  if (!passage) {
    $("#study-question").textContent = "Add a passage first, then create a question.";
    $("#study-question-wrap").hidden = false;
    return;
  }
  const firstSentence = (passage.match(/[^.!?]+[.!?]?/) || [passage])[0].trim();
  const words = firstSentence.split(/\s+/).slice(0, 18).join(" ");
  $("#study-question").textContent = `In your own words, what is the main idea in this passage? Start with: “${words}${words.length < firstSentence.length ? "…" : ""}”`;
  $("#study-question-wrap").hidden = false;
});

$("#dictionary-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  await lookupDictionaryWord();
});

$("#dictionary-result").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-base-word]");
  if (!button) return;
  await lookupDictionaryWord(button.dataset.baseWord, button.dataset.originalWord, "wiktionary", button.dataset.lookupId);
});

$("#dictionary-word").addEventListener("input", () => {
  dictionaryLookupSequence += 1;
  $("#dictionary-result").replaceChildren();
  $("#dictionary-status").textContent = "Word changed. Choose Look up to request a definition.";
});

$("#dictionary-language").addEventListener("change", async () => {
  dictionaryLookupSequence += 1;
  const language = $("#dictionary-language").value;
  await setLocal({ dictionaryLanguage: language });
  updateDictionarySourceInfo();
  $("#dictionary-result").replaceChildren();
  $("#dictionary-status").textContent = "Language changed. Choose Look up to request a definition.";
});

$("#save-study").addEventListener("click", async () => {
  const passage = $("#study-passage").value.trim();
  const answer = $("#study-answer").value.trim();
  if (!passage || !answer) { $("#study-status").textContent = "Add a passage and an answer before saving."; return; }
  const { savedNotes = [] } = await getLocal("savedNotes");
  const note = {
    id: crypto.randomUUID(),
    title: currentContext?.pageTitle || "Study notes",
    passage,
    notes: answer,
    createdAt: new Date().toISOString(),
  };
  await setLocal({ savedNotes: [note, ...savedNotes].slice(0, 30) });
  await logActivity("Saved study notes", note.title);
  $("#study-status").textContent = "Your study notes are saved in this browser.";
});

$("#speech-speed").addEventListener("input", async (event) => {
  const speed = Number(event.target.value);
  $("#speed-value").textContent = `${speed.toFixed(1).replace(".0", "")}×`;
  await setLocal({ speechSpeed: speed });
});
$("#speech-voice").addEventListener("change", async (event) => {
  window.__readWritePreferences = { ...window.__readWritePreferences, speechVoice: event.target.value };
  await setLocal({ speechVoice: event.target.value });
});
["access-font", "access-text-size", "access-line-spacing", "access-letter-spacing", "access-word-spacing", "access-contrast"]
  .forEach((id) => {
    $(`#${id}`).addEventListener("input", async () => {
      const prefs = readAccessibilityControls();
      applyAccessibilityPreferences(prefs);
      await setLocal({ accessibilityPreferences: prefs });
    });
    $(`#${id}`).addEventListener("change", async () => {
      const prefs = readAccessibilityControls();
      applyAccessibilityPreferences(prefs);
      await setLocal({ accessibilityPreferences: prefs });
    });
  });
if ("speechSynthesis" in window) {
  window.speechSynthesis.addEventListener?.("voiceschanged", populateSpeechVoices);
}

$("#clear-data").addEventListener("click", () => $("#confirm-clear").showModal());
$("#confirm-clear-button").addEventListener("click", async (event) => {
  event.preventDefault();
  await chrome.storage.local.clear();
  const sessionRecords = await chrome.storage.session.get(null);
  await chrome.storage.session.remove(Object.keys(sessionRecords).filter((key) => key.startsWith("dashboardContext:")));
  currentContext = null;
  speechText = "";
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  $("#speech-speed").value = "1";
  $("#speed-value").textContent = "1×";
  $("#speech-voice").value = "";
  window.__readWritePreferences = { speechVoice: "" };
  applyAccessibilityPreferences({});
  predictionEnabled = true;
  $("#prediction-toggle").textContent = "Turn off";
  $("#prediction-toggle").setAttribute("aria-pressed", "true");
  renderPredictions();
  $("#confirm-clear").close();
  $("#settings-status").textContent = "All local extension data and preferences have been removed.";
  renderActivity();
  renderSavedWords();
});
$("#confirm-clear").addEventListener("click", (event) => {
  if (event.target === $("#confirm-clear")) $("#confirm-clear").close();
});

setupSpeechRecognition();

(async () => {
  const { speechSpeed = 1, speechVoice = "", wordPredictionEnabled = true, accessibilityPreferences = {} } =
    await getLocal(["speechSpeed", "speechVoice", "wordPredictionEnabled", "accessibilityPreferences"]);
  window.__readWritePreferences = { speechVoice };
  applyAccessibilityPreferences(accessibilityPreferences);
  $("#speech-speed").value = String(Math.min(2, Math.max(0.5, Number(speechSpeed) || 1)));
  $("#speed-value").textContent = `${Number($("#speech-speed").value).toFixed(1).replace(".0", "")}×`;
  predictionEnabled = wordPredictionEnabled !== false;
  $("#prediction-toggle").textContent = predictionEnabled ? "Turn off" : "Turn on";
  $("#prediction-toggle").setAttribute("aria-pressed", String(predictionEnabled));
  populateSpeechVoices();
  renderPredictions();
  await loadContext();
  await renderActivity();
})();
