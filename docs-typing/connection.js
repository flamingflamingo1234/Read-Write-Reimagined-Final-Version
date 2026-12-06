const status = document.querySelector("#status");
document.querySelector("#connect").addEventListener("click", async () => {
  try {
    const tabId = Number(new URLSearchParams(location.search).get("tabId"));
    if (!Number.isInteger(tabId) || tabId <= 0) throw new Error("Open this page from Voice to Text in the Google Docs tab.");
    const granted = await chrome.permissions.contains({ permissions: ["debugger"] });
    if (!granted) throw new Error("This is the standard build. Direct Google Docs typing requires the separately approved Docs typing build with debugger permission.");
    const response = await chrome.runtime.sendMessage({ type: "DOCS_TYPING_CONNECT", tabId });
    if (!response?.ok) throw new Error(response?.message || "The document could not be connected.");
    status.textContent = "Connected. Return to your Google Doc, click its cursor position, and choose Voice to Text.";
  } catch (error) { status.textContent = error.message; }
});
document.querySelector("#revoke").addEventListener("click", async () => {
  const tabId = Number(new URLSearchParams(location.search).get("tabId"));
  const response = await chrome.runtime.sendMessage({ type: "DOCS_TYPING_DISCONNECT", tabId });
  status.textContent = response?.ok ? "This Google Doc is disconnected." : response?.message || "Could not disconnect this tab.";
});
