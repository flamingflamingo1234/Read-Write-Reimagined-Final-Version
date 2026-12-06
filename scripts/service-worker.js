const CONTENT_SCRIPTS = [
  "scripts/feature-config.js",
  "dashboard/writing-tools.js",
  "scripts/dictionary-provider.js",
  "scripts/floating-tools.js",
  "scripts/content-script.js",
];
importScripts("feature-config.js");
importScripts("dictionary-provider.js");
importScripts("assistant-client.js");
importScripts("docs-typing.js");

chrome.runtime.onConnect?.addListener(port => {
  if (port.name !== "read-write-popup"
    || port.sender?.url !== chrome.runtime.getURL("popup/popup.html")) return;
  // Capture the source at opening, not whichever tab is active at closing.
  const sourceTab = getActiveTab().catch(() => null);
  port.onDisconnect.addListener(() => {
    sourceTab.then(tab => {
      if (Number.isInteger(tab?.id)) {
        // Never inject into a page just to stop a session that may not exist.
        chrome.tabs.sendMessage(tab.id, { type: "STOP_READING" }).catch(() => {});
      }
    });
  });
});

const RESTRICTED_PAGE_MESSAGE =
  "Chrome blocks extensions from adding the toolbar to this page. Open a regular webpage to use it, or open the student dashboard.";
const LOCAL_FILE_ACCESS_MESSAGE =
  "Chrome is blocking Read&Write from this local file. Open chrome://extensions, select Read&Write Reimagined > Details, turn on “Allow access to file URLs,” then reload the file. This enables local HTML pages, but does not guarantee toolbar access in Chrome’s built-in PDF viewer.";
const LOCAL_FILE_VIEWER_MESSAGE =
  "Chrome could not add the toolbar to this local file. Chrome’s built-in PDF viewer can block the toolbar even when “Allow access to file URLs” is on. Open the student dashboard and paste the text you want to work with, or use a regular webpage.";
const LOCAL_PDF_MESSAGE =
  "Chrome’s built-in PDF viewer prevents the tools from reading this PDF, even when “Allow access to file URLs” is on. Open the student dashboard and paste the text you want to work with, or use a regular webpage.";

function isLocalFilePage(url) {
  try {
    return new URL(url).protocol === "file:";
  } catch {
    return false;
  }
}

async function pageSupportsExtensionAccess(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "file:") {
      return await chrome.extension.isAllowedFileSchemeAccess();
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    return parsed.hostname !== "chromewebstore.google.com"
      && !(parsed.hostname === "chrome.google.com" && parsed.pathname.startsWith("/webstore"));
  } catch {
    return false;
  }
}

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab?.id) throw new Error("Open a webpage first, then try again.");
  return tab;
}

function dashboardContextKey(url) {
  try {
    const parsed = new URL(url);
    if (`${parsed.protocol}//${parsed.host}${parsed.pathname}` !== chrome.runtime.getURL("dashboard/dashboard.html")) return null;
    const launch = parsed.searchParams.get("launch");
    return launch && /^[\da-f-]{36}$/i.test(launch) ? `dashboardContext:${launch}` : null;
  } catch {
    return null;
  }
}

async function openDashboard(context, params = {}) {
  const launch = crypto.randomUUID();
  const key = `dashboardContext:${launch}`;
  const url = chrome.runtime.getURL(`dashboard/dashboard.html?${new URLSearchParams({ ...params, launch })}`);
  // Store before navigation so even an immediately loaded dashboard sees its own text.
  await chrome.storage.session.set({ [key]: context });
  try {
    const tab = await chrome.tabs.create({ url });
    await chrome.storage.session.set({ [key]: { ...context, dashboardTabId: tab.id } });
  } catch (error) {
    await chrome.storage.session.remove(key);
    throw error;
  }
}

chrome.tabs.onRemoved.addListener(async (tabId) => {
  const records = await chrome.storage.session.get(null);
  const keys = Object.keys(records).filter((key) =>
    key.startsWith("dashboardContext:") && records[key]?.dashboardTabId === tabId);
  if (!keys.length) return;
  const tabs = await chrome.tabs.query({});
  for (const key of keys) {
    const remainingTab = tabs.find((tab) => dashboardContextKey(tab.url) === key);
    if (remainingTab) {
      // A duplicated dashboard shares its launch; keep it until the last copy closes.
      await chrome.storage.session.set({ [key]: { ...records[key], dashboardTabId: remainingTab.id } });
    } else {
      await chrome.storage.session.remove(key);
    }
  }
});

async function ensureContentScript(tabId) {
  const tab = await chrome.tabs.get(tabId);
  if (!await pageSupportsExtensionAccess(tab.url)) {
    throw new Error(isLocalFilePage(tab.url) ? LOCAL_FILE_ACCESS_MESSAGE : RESTRICTED_PAGE_MESSAGE);
  }
  if (isLocalFilePage(tab.url)) {
    let documentInfo;
    try {
      [documentInfo] = await chrome.scripting.executeScript({
        target: { tabId },
        func: () => document.contentType === "application/pdf",
      });
    } catch {
      throw new Error(LOCAL_FILE_VIEWER_MESSAGE);
    }
    // Chrome may let scripts run in the PDF's outer document without giving
    // them access to the viewer's text. Do not mistake that for tool support.
    if (documentInfo?.result) throw new Error(LOCAL_PDF_MESSAGE);
  }
  let ping;
  try {
    ping = await chrome.tabs.sendMessage(tabId, { type: "PING" });
  } catch {}
  if (ping?.version === chrome.runtime.getManifest().version) return false;
  if (ping?.ok) {
    throw new Error("Reload this webpage to update the Read&Write toolbar.");
  }
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: CONTENT_SCRIPTS });
  } catch (error) {
    if (isLocalFilePage(tab.url)) throw new Error(LOCAL_FILE_VIEWER_MESSAGE);
    throw error;
  }
  return true;
}

async function sendToTab(tabId, message) {
  await ensureContentScript(tabId);
  return chrome.tabs.sendMessage(tabId, message);
}

async function readPageContext(tabId) {
  const [frame] = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const source = document.querySelector("article, main, [role='main']") || document.body;
      let pageText = "";
      if (source) {
        const readable = source.cloneNode(true);
        readable.querySelectorAll(
          "nav, aside, footer, header, script, style, noscript, [aria-hidden='true'], [role='navigation'], [role='advertisement'], .advertisement, .ad-container",
        ).forEach((node) => node.remove());
        pageText = readable.innerText?.trim().slice(0, 12000) || "";
      }
      return {
        selection: window.getSelection()?.toString().trim() || "",
        pageText,
      };
    },
  });
  return frame?.result || { selection: "", pageText: "" };
}

async function saveWord(word, title = "") {
  const normalized = word.trim().replace(/\s+/g, " ");
  if (!normalized) throw new Error("Select a word or phrase on the page first.");
  const { savedWords = [] } = await chrome.storage.local.get("savedWords");
  const exists = savedWords.some((item) => item.text.toLowerCase() === normalized.toLowerCase());
  if (exists) return { alreadySaved: true };
  const entry = {
    id: crypto.randomUUID(),
    text: normalized,
    source: title,
    note: "",
    collection: "General",
    savedAt: new Date().toISOString(),
  };
  await chrome.storage.local.set({ savedWords: [entry, ...savedWords] });
  return { alreadySaved: false };
}

// Capabilities are temporary, bounded, and local to the requesting document.
// A client-supplied source flag alone must never authorize phrase input.
const dictionaryBaseLookups = new Map();
function dictionarySenderKey(sender) {
  return JSON.stringify([sender.tab?.id ?? null, sender.frameId ?? null, sender.documentId || sender.url || ""]);
}

async function lookupDictionary(word, languageCode = "en", source = "", lookupId = "", senderKey = "") {
  const selectedLanguage = String(languageCode || "en").toLowerCase();
  const now = Date.now();
  for (const [id, grant] of dictionaryBaseLookups) {
    if (grant.expires <= now) dictionaryBaseLookups.delete(id);
  }
  let sourceLinked = false;
  if (lookupId) {
    const grant = dictionaryBaseLookups.get(lookupId);
    if (source !== "wiktionary" || !grant || grant.language !== selectedLanguage
        || grant.senderKey !== senderKey || !grant.words.includes(word)) {
      return { ok: false, message: "That base-form lookup has expired or is not supported. Look up the original word again." };
    }
    sourceLinked = true;
  }
  let primary = await lookupDictionaryAtSource(word, selectedLanguage, source === "wiktionary", sourceLinked);
  // Free Dictionary API does not expose structured inflection links. Consult
  // Wiktionary for the original English form only, never an invented stem.
  if (selectedLanguage === "en" && source !== "wiktionary"
      && (primary.notFound || primary.result?.definitions.some((item) =>
        /\b(?:plural|singular|past|participle|inflection|conjugation|comparative|superlative)\b.*\bof\b/i.test(item.definition)))) {
    const fallback = await lookupDictionaryAtSource(word, selectedLanguage, true);
    if (fallback.ok || !primary.ok) primary = fallback;
  }
  if (primary.ok && primary.result.baseForms?.length) {
    while (dictionaryBaseLookups.size >= 128) dictionaryBaseLookups.delete(dictionaryBaseLookups.keys().next().value);
    const id = crypto.randomUUID();
    dictionaryBaseLookups.set(id, {
      words: primary.result.baseForms, language: selectedLanguage, senderKey, expires: now + 10 * 60 * 1000,
    });
    primary.result.baseFormLookupId = id;
  }
  return primary;
}

async function lookupDictionaryAtSource(word, languageCode = "en", useWiktionary = false, sourceLinked = false) {
  const selectedLanguage = String(languageCode || "en").toLowerCase();
  const configuredLanguage = ReadWriteDictionaryProvider.getLanguage(selectedLanguage);
  if (!configuredLanguage) {
    return { ok: false, message: "That dictionary language is not supported. Choose one of the listed languages." };
  }
  const language = useWiktionary
    ? { ...configuredLanguage, ...ReadWriteDictionaryProvider.wiktionarySource() }
    : configuredLanguage;
  const isEnglishApi = selectedLanguage === "en" && !useWiktionary;
  let normalized;
  try {
    normalized = sourceLinked
      ? ReadWriteDictionaryProvider.validateBaseForm(word)
      : ReadWriteDictionaryProvider.normalizeWord(word);
  } catch (error) {
    return { ok: false, message: error.message };
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(`${language.endpoint}${encodeURIComponent(normalized)}`, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (response.status === 404) {
      return {
        ok: false,
        notFound: true,
        message: `No ${language.label} definition was found for “${normalized}”. Check the spelling or try another word.`,
      };
    }
    if (!response.ok) {
      return { ok: false, message: "The dictionary provider is unavailable right now. Try again later." };
    }
    let entries;
    try {
      entries = await response.json();
    } catch {
      return { ok: false, message: "The dictionary provider returned an unreadable response. Try again later." };
    }
    const hasExpectedShape = isEnglishApi
      ? Array.isArray(entries) && (entries.length === 0 || entries.some((entry) => entry && Array.isArray(entry.meanings)))
      : entries && typeof entries === "object" && !Array.isArray(entries)
        && (entries[selectedLanguage] === undefined || Array.isArray(entries[selectedLanguage]));
    if (!hasExpectedShape) {
      return { ok: false, message: "The dictionary provider returned an unexpected response. Try again later." };
    }
    let result;
    try {
      result = isEnglishApi
        ? ReadWriteDictionaryProvider.formatEntry(entries, normalized)
        : ReadWriteDictionaryProvider.formatWiktionaryEntry(entries, selectedLanguage, normalized);
    } catch {
      return { ok: false, message: "The dictionary provider returned an unexpected response. Try again later." };
    }
    if (!result) {
      return {
        ok: false,
        notFound: true,
        message: `No ${language.label} definition was found for “${normalized}”. Try another word.`,
      };
    }
    return {
      ok: true,
      result,
      source: {
        providerName: language.providerName,
        providerUrl: language.providerUrl,
        corpusName: language.corpusName,
        corpusUrl: language.corpusUrl,
      },
    };
  } catch (error) {
    if (error?.name === "AbortError") {
      return { ok: false, message: "The dictionary provider took too long to respond. Try again later." };
    }
    return { ok: false, message: "The dictionary provider could not be reached. Check your connection and try again." };
  } finally {
    clearTimeout(timeout);
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (["OPEN_DOCS_TYPING", "DOCS_TYPING_STATUS", "DOCS_TYPING_START", "DOCS_TYPING_CONNECT", "DOCS_TYPING_DISCONNECT", "DOCS_INSERT_TEXT"].includes(message?.type)) {
    ReadWriteDocsTyping.handle(message, sender).then(sendResponse)
      .catch(error => sendResponse({ ok: false, message: error.message }));
    return true;
  }
  if (message?.type === "AI_ASSIST" || message?.type === "AI_REPORT") {
    if (globalThis.ReadWriteFeatures?.aiAssistantEnabled !== true) {
      sendResponse({ ok: false, message: "AI is disabled in this build. Nothing was sent." });
      return false;
    }
    ReadWriteAssistantClient.request(message).then(sendResponse).catch(() =>
      sendResponse({ ok: false, message: "The AI connection could not be read. Reconnect and try again." }));
    return true;
  }
  if (message?.type === "OPEN_AI_CONNECTION") {
    if (globalThis.ReadWriteFeatures?.aiAssistantEnabled !== true) {
      sendResponse({ ok: false, message: "AI is disabled in this build." });
      return false;
    }
    chrome.tabs.create({ url: chrome.runtime.getURL("settings/ai-connection.html") })
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false, message: "Could not open AI connection settings." }));
    return true;
  }
  if (message?.type === "TOGGLE_TOOLBAR") {
    (async () => {
      const tab = sender.tab?.id ? sender.tab : await getActiveTab();
      const injectedNow = await ensureContentScript(tab.id);
      const result = await chrome.tabs.sendMessage(tab.id, { type: "TOGGLE_LAUNCHER" });
      sendResponse({
        ok: true,
        visible: result?.visible,
        message: injectedNow
          ? "Floating launcher added. Click it to open the tools."
          : result?.visible ? "Floating launcher shown." : "Floating launcher hidden.",
      });
    })().catch((error) => sendResponse({ ok: false, message: error.message }));
    return true;
  }

  if (message?.type === "OPEN_TOOL") {
    (async () => {
      const tab = sender.tab?.id ? sender.tab : await getActiveTab();
      const context = await sendToTab(tab.id, { type: "GET_CONTEXT" });
      const tool = message.tool;

      if (tool === "vocabulary") {
        const result = await saveWord(context.selection, tab.title);
        sendResponse({
          ok: true,
          message: result.alreadySaved ? "That word is already saved." : "Word added to Saved Words.",
        });
        return;
      }

      const launchContext = {
        text: context.selection || context.pageText,
        selectedText: context.selection,
        pageTitle: tab.title || "Current webpage",
        sourceUrl: tab.url || "",
        sourceTabId: tab.id,
        tool,
        createdAt: new Date().toISOString(),
      };

      const pageByTool = {
        explain: "reading",
        dictionary: "dictionary",
        "passage-notes": "reading",
        simplify: "writing",
        summarize: "writing",
        "key-sentences": "writing",
        "speech-input": "writing",
        "word-prediction": "writing",
        "check-it": "writing",
        "study-notes": "studying",
        "saved-words": "saved-words",
        "highlights-library": "highlights",
        help: "help",
        settings: "settings",
      };
      const page = pageByTool[tool] || "home";
      await openDashboard(launchContext, { page, tool: tool || "" });
      sendResponse({ ok: true });
    })().catch((error) => sendResponse({ ok: false, message: error.message }));
    return true;
  }

  if (message?.type === "RUN_ON_SOURCE" || message?.type === "RUN_ON_ACTIVE_TAB") {
    (async () => {
      let tabId;
      if (message.type === "RUN_ON_ACTIVE_TAB") {
        tabId = (await getActiveTab()).id;
      } else {
        const key = dashboardContextKey(sender.url);
        const records = key ? await chrome.storage.session.get(key) : {};
        tabId = records[key]?.sourceTabId;
        if (!tabId) throw new Error("Open a tool from a webpage first.");
      }
      const { speechSpeed = 1, speechVoice = "" } = await chrome.storage.local.get(["speechSpeed", "speechVoice"]);
      const result = await sendToTab(tabId, { type: message.command, speechSpeed, speechVoice });
      sendResponse(result?.ok
        ? { ok: true }
        : { ok: false, message: result?.message || "The tool could not run on that page." });
    })().catch((error) => sendResponse({ ok: false, message: error.message }));
    return true;
  }

  if (message?.type === "SAVE_WORD") {
    (async () => {
      const result = await saveWord(message.text, message.source);
      sendResponse({ ok: true, ...result });
    })().catch((error) => sendResponse({ ok: false, message: error.message }));
    return true;
  }

  if (message?.type === "LOOKUP_DICTIONARY") {
    lookupDictionary(message.word, message.language, message.source, message.baseFormLookupId, dictionarySenderKey(sender))
      .then(sendResponse)
      .catch(() => sendResponse({ ok: false, message: "The dictionary provider could not be reached. Check your connection and try again." }));
    return true;
  }

  if (message?.type === "SAVE_HIGHLIGHT") {
    (async () => {
      const text = String(message.item?.text || "").trim();
      const color = message.item?.color;
      const allowedColors = ["yellow", "blue", "pink", "green"];
      if (!text || text.length > 10000) throw new Error("Select a shorter passage to save.");
      if (!allowedColors.includes(color)) throw new Error("Choose a supported highlight color.");
      const { collectedHighlights = [] } = await chrome.storage.local.get("collectedHighlights");
      const item = {
        id: String(message.item.id || crypto.randomUUID()),
        text,
        color,
        pageUrl: String(message.item.pageUrl || "").slice(0, 2000),
        source: String(message.item.source || sender.tab?.title || "Webpage").slice(0, 300),
        applied: message.item.applied === true,
        sourceTabId: sender.tab?.id,
        collectedAt: new Date().toISOString(),
      };
      await chrome.storage.local.set({ collectedHighlights: [item, ...collectedHighlights].slice(0, 500) });
      sendResponse({ ok: true, item });
    })().catch((error) => sendResponse({ ok: false, message: error.message }));
    return true;
  }

  if (message?.type === "REMOVE_HIGHLIGHT") {
    (async () => {
      const { collectedHighlights = [] } = await chrome.storage.local.get("collectedHighlights");
      const item = collectedHighlights.find((entry) => entry.id === message.id);
      if (item?.sourceTabId) {
        try {
          await chrome.tabs.sendMessage(item.sourceTabId, { type: "REMOVE_PAGE_HIGHLIGHT", id: item.id });
        } catch {
          // The saved item can still be removed if its source tab is closed or restricted.
        }
      }
      await chrome.storage.local.set({
        collectedHighlights: collectedHighlights.filter((entry) => entry.id !== message.id),
      });
      sendResponse({ ok: true });
    })().catch((error) => sendResponse({ ok: false, message: error.message }));
    return true;
  }

  if (message?.type === "UPDATE_HIGHLIGHT") {
    (async () => {
      const allowedColors = ["yellow", "blue", "pink", "green"];
      if (!allowedColors.includes(message.color)) throw new Error("Choose a supported highlight color.");
      const { collectedHighlights = [] } = await chrome.storage.local.get("collectedHighlights");
      const item = collectedHighlights.find((entry) => entry.id === message.id);
      if (!item) throw new Error("That highlight could not be found.");
      await chrome.storage.local.set({
        collectedHighlights: collectedHighlights.map((entry) =>
          entry.id === item.id ? { ...entry, color: message.color } : entry),
      });
      if (item.sourceTabId) {
        try {
          await chrome.tabs.sendMessage(item.sourceTabId, {
            type: "RECOLOR_PAGE_HIGHLIGHT",
            id: item.id,
            color: message.color,
          });
        } catch {
          // Persist the new color even if the source tab is closed or restricted.
        }
      }
      sendResponse({ ok: true });
    })().catch((error) => sendResponse({ ok: false, message: error.message }));
    return true;
  }

  if (message?.type === "OPEN_DASHBOARD") {
    (async () => {
      const emptyContext = {
        text: "",
        selectedText: "",
        pageTitle: "Current webpage",
        tool: "dashboard",
        createdAt: new Date().toISOString(),
      };
      let launchContext = emptyContext;
      try {
        const tab = sender.tab?.id ? sender.tab : await getActiveTab();
        const context = await pageSupportsExtensionAccess(tab.url)
          ? await readPageContext(tab.id)
          : { selection: "", pageText: "" };
        launchContext = {
          ...emptyContext,
          text: context.selection || context.pageText,
          selectedText: context.selection,
          pageTitle: tab.title || "Current webpage",
          sourceUrl: tab.url || "",
          sourceTabId: tab.id,
        };
      } catch {
        // The dashboard can still open on restricted browser pages without page context.
      }
      await openDashboard(launchContext, message.page ? { page: message.page } : {});
      sendResponse({ ok: true });
    })().catch((error) => sendResponse({ ok: false, message: error.message }));
    return true;
  }

  if (message?.type === "SAVE_ACTIVITY") {
    (async () => {
      const { recentActivity = [] } = await chrome.storage.local.get("recentActivity");
      const item = {
        id: crypto.randomUUID(),
        label: message.label,
        detail: message.detail || "",
        createdAt: new Date().toISOString(),
      };
      await chrome.storage.local.set({ recentActivity: [item, ...recentActivity].slice(0, 8) });
      sendResponse({ ok: true });
    })().catch((error) => sendResponse({ ok: false, message: error.message }));
    return true;
  }
});
