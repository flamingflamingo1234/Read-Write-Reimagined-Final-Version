// Only the separately approved Docs build declares debugger permission.
// A Voice to Text click readies the active Doc automatically; no arbitrary commands exposed.
(() => {
  const busy = new Set();
  const viewOnlyMessage = "Google Docs says this document is view-only in this browser. Switch to Editing, use an account with edit access, or update the test document’s sharing permissions. No new dictation was inserted.";
  function inspectEditAccess() {
    const readOnly = [...document.querySelectorAll('button, [role="button"], a[aria-label]')]
      .some(node => {
        if (!node.getClientRects().length) return false;
        const style = getComputedStyle(node);
        return style.visibility !== "hidden" && style.opacity !== "0"
          && /^(?:Request edit access(?:\.|$)|View only(?:\b|$)|Current mode:\s*Viewing)/i
            .test((node.getAttribute("aria-label") || node.textContent || "").trim());
      });
    return { readOnly };
  }
  const isViewOnly = async tabId => {
    const [check] = await chrome.scripting.executeScript({ target: { tabId }, func: inspectEditAccess });
    return check?.result?.readOnly === true;
  };
  const documentId = url => {
    try {
      const parsed = new URL(url);
      return parsed.origin === "https://docs.google.com"
        ? parsed.pathname.match(/^\/document\/(?:u\/\d+\/)?d\/([^/]+)\/edit(?:\/|$)/)?.[1] || "" : "";
    } catch { return ""; }
  };
  const key = tabId => `rwDocsTyping:${tabId}`;
  const connected = async tab => {
    if (!tab?.id || !documentId(tab.url)) return false;
    const saved = (await chrome.storage.session.get(key(tab.id)))[key(tab.id)];
    return saved === documentId(tab.url) && await chrome.permissions.contains({ permissions: ["debugger"] });
  };
  globalThis.ReadWriteDocsTyping = {
    async handle(message, sender) {
      const tab = sender.tab;
      if (message.type === "DOCS_TYPING_CONNECT" || message.type === "DOCS_TYPING_DISCONNECT") {
        if (sender.url?.split("?")[0] !== chrome.runtime.getURL("docs-typing/connection.html")) throw new Error("Open the Google Docs typing connection page first.");
        if (message.type === "DOCS_TYPING_DISCONNECT") {
          await chrome.storage.session.remove(key(message.tabId));
          return { ok: true };
        }
        const target = await chrome.tabs.get(message.tabId);
        const id = documentId(target.url);
        if (!id || !await chrome.permissions.contains({ permissions: ["debugger"] })) throw new Error("Google Docs typing permission has not been granted.");
        await chrome.storage.session.set({ [key(target.id)]: id });
        return { ok: true };
      }
      if (!tab?.id || sender.frameId && sender.frameId !== 0 || !documentId(tab.url)) throw new Error("Direct document typing is available only in a Google Docs document tab.");
      const current = await chrome.tabs.get(tab.id);
      if (documentId(current.url) !== documentId(tab.url)) throw new Error("The document changed. Click Voice to Text again in this Doc.");
      if (message.type === "OPEN_DOCS_TYPING") {
        await chrome.tabs.create({ url: `${chrome.runtime.getURL("docs-typing/connection.html")}?tabId=${tab.id}` });
        return { ok: true };
      }
      if (message.type === "DOCS_TYPING_STATUS") {
        if (await isViewOnly(tab.id)) return { ok: true, connected: false, readOnly: true, message: viewOnlyMessage };
        return { ok: true, connected: await connected(current) };
      }
      if (message.type === "DOCS_TYPING_START") {
        if (!current.active) throw new Error("Return to this Google Docs tab before starting dictation.");
        if (!await chrome.permissions.contains({ permissions: ["debugger"] })) {
          return { ok: false, connected: false, message: "This standard download does not include direct Google Docs typing. Use the Docs-ready download; no feature-enable step is needed." };
        }
        if (await isViewOnly(tab.id)) return { ok: false, connected: false, readOnly: true, message: viewOnlyMessage };
        await chrome.storage.session.set({ [key(tab.id)]: documentId(current.url) });
        return { ok: true, connected: true };
      }
      if (message.type !== "DOCS_INSERT_TEXT") throw new Error("Unsupported Google Docs operation.");
      if (!await connected(current)) throw new Error("Click Voice to Text or Start dictation before inserting.");
      if (!current.active) throw new Error("Return to this Google Docs tab before dictating.");
      if (typeof message.text !== "string" || !message.text.trim() || message.text.length > 12000) throw new Error("This dictated phrase cannot be inserted.");
      if (busy.has(tab.id)) throw new Error("The previous dictated phrase is still being inserted.");
      busy.add(tab.id);
      let attached = false;
      try {
        if (await isViewOnly(tab.id)) throw new Error(viewOnlyMessage);
        const [focused] = await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => {
            const frame = document.querySelector(".docs-texteventtarget-iframe, .kix-texteventtarget-iframe");
            const doc = frame?.contentDocument;
            const editor = doc?.querySelector('[contenteditable="true"], [contenteditable="plaintext-only"], [role="textbox"]');
            if (!editor || editor.getAttribute("aria-readonly") === "true") return false;
            frame.focus({ preventScroll: true });
            editor.focus({ preventScroll: true });
            return doc.activeElement === editor;
          },
        });
        if (!focused?.result) throw new Error("Click inside the editable Google Doc to place its cursor, then start Voice to Text again.");
        const stillCurrent = await chrome.tabs.get(tab.id);
        if (!stillCurrent.active || documentId(stillCurrent.url) !== documentId(current.url)) throw new Error("The active document changed. Nothing was inserted.");
        await chrome.debugger.attach({ tabId: tab.id }, "1.3");
        attached = true;
        await chrome.debugger.sendCommand({ tabId: tab.id }, "Input.insertText", { text: message.text });
        return { ok: true };
      } finally {
        if (attached) await chrome.debugger.detach({ tabId: tab.id }).catch(() => {});
        busy.delete(tab.id);
      }
    },
  };
})();
