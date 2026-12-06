/* Background-only transport. Never injected into webpages. */
globalThis.ReadWriteAssistantClient = {
  async request(message) {
    if (globalThis.ReadWriteFeatures?.aiAssistantEnabled !== true) {
      return { ok: false, message: "AI is disabled in this build. Nothing was sent." };
    }
    const reporting = message.type === "AI_REPORT";
    if (reporting ? !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(message.requestId || "")
      : (message.consent !== true || !["Explain", "Simplify", "Summarize", "Vocabulary"].includes(message.action)
        || typeof message.text !== "string" || !message.text.trim() || message.text.length > 12000)) {
      return { ok: false, message: "Confirm the exact text and action before sending 1–12,000 characters. Nothing was sent." };
    }
    const { rwAiEndpoint } = await chrome.storage.local.get("rwAiEndpoint");
    const { rwAiToken } = await chrome.storage.session.get("rwAiToken");
    if (!rwAiEndpoint || !rwAiToken) return { ok: false, message: "AI is temporarily unavailable because the secure backend is not connected. Its operator must complete the adult-only testing review before connecting it. Nothing was sent." };
    let url;
    try {
      url = new URL(rwAiEndpoint);
      if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash
          || url.pathname !== "/api/ai/assist") throw new Error();
    } catch { return { ok: false, message: "The AI backend address is invalid. Reconnect before sending text." }; }
    if (!await chrome.permissions.contains({ origins: [`${url.origin}/*`] })) {
      return { ok: false, message: "Backend access permission is missing. Open AI connection settings to grant access. Nothing was sent." };
    }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 55000);
    try {
      const response = await fetch(reporting ? url.href.replace(/\/assist$/, "/report") : url.href, {
        method: "POST",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        redirect: "error",
        cache: "no-store",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${rwAiToken}` },
        body: JSON.stringify(reporting ? { requestId: message.requestId } : { text: message.text, action: message.action, consent: true }),
        signal: controller.signal,
      });
      let data;
      try { data = await response.json(); }
      catch { return { ok: false, message: "The AI backend returned an unreadable response. Check the backend address." }; }
      if (!response.ok) {
        const known = {
          400: "The backend rejected the text or consent. Review the text and confirm again.",
          401: "The AI connection token is invalid or expired. Reconnect with a new token.",
          404: "This result can no longer be reported here. Tell a trusted adult or the service operator.",
          422: "The safety check withheld this request or response. Ask a trusted adult or teacher for help with this topic.",
          429: "The AI request limit or OpenAI quota was reached. Wait or ask the backend owner to check billing.",
          502: "OpenAI did not return a complete result. Try a shorter passage or try later.",
          503: "AI is disabled or unavailable. Ask the operator to verify adult-test approval and private backend configuration. No AI result is available.",
          504: "The AI request timed out. It may already have reached OpenAI. Confirm again to retry.",
        };
        return { ok: false, message: known[response.status] || "The AI backend is unavailable. Check the connection and try later." };
      }
      if (reporting) return data.reported === true
        ? { ok: true } : { ok: false, message: "The report was not confirmed. Tell a trusted adult or the service operator." };
      if (data.provider !== "OpenAI" || typeof data.result !== "string" || !data.result.trim() || data.result.length > 100000
          || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(data.requestId || "")) {
        return { ok: false, message: "The AI backend returned an unexpected or empty result. No result is available." };
      }
      return { ok: true, result: data.result, provider: data.provider, requestId: data.requestId };
    } catch (error) {
      return { ok: false, message: error?.name === "AbortError"
        ? "The AI request timed out. It may already have reached OpenAI. Confirm again to retry."
        : "The AI backend could not be reached. Check your connection and backend address. No result is available." };
    } finally { clearTimeout(timeout); }
  },
};
