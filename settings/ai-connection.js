(() => {
if (globalThis.ReadWriteFeatures?.aiAssistantEnabled !== true) return;
document.querySelector("#connection-title").textContent = "Connect AI Assistant";
document.querySelector("#ai-setup").hidden = false;
document.querySelector("#ai-setup").inert = false;
document.querySelector("#eligibility").hidden = false;
document.querySelector("#disabled-notice").hidden = true;
const backend = document.querySelector("#backend");
const token = document.querySelector("#token");
const status = document.querySelector("#status");
let busy = false;
chrome.storage.local.get("rwAiEndpoint").then(async ({ rwAiEndpoint }) => {
  if (rwAiEndpoint) backend.value = new URL(rwAiEndpoint).origin;
  const { rwAiToken } = await chrome.storage.session.get("rwAiToken");
  status.textContent = rwAiToken ? "Connection saved for this Chrome session. No text has been sent." : "Not connected.";
}).catch(() => { status.textContent = "Could not read connection settings. Try reloading this page."; });

document.querySelector("#connection").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy) return;
  let url;
  try {
    url = new URL(backend.value);
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash
        || !["/", "/api", "/api/"].includes(url.pathname)) throw new Error();
    if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token.value.trim()) || token.value.length > 1024) throw new Error();
  } catch {
    status.textContent = "Enter an HTTPS backend origin and a valid extension connection token, not an OpenAI API key.";
    return;
  }
  // Must start in the submit gesture for Chrome's optional-permission prompt.
  const permission = chrome.permissions.request({ origins: [`${url.origin}/*`] });
  busy = true;
  try {
    if (!await permission) throw new Error("Backend access was not allowed. Nothing was sent.");
    await chrome.storage.session.set({ rwAiToken: token.value.trim() });
    await chrome.storage.local.set({ rwAiEndpoint: `${url.origin}/api/ai/assist` });
    token.value = "";
    status.textContent = "Connection saved for this Chrome session. Return to the AI workspace to review and confirm each request. No text has been sent.";
  } catch (error) { status.textContent = error.message || "Could not save the AI connection."; }
  finally { busy = false; }
});
document.querySelector("#disconnect").addEventListener("click", async () => {
  if (busy) return;
  try {
    await chrome.storage.session.remove("rwAiToken");
    await chrome.storage.local.remove("rwAiEndpoint");
    token.value = "";
    status.textContent = "Disconnected. New requests cannot be sent. Any request already sent may still finish.";
  } catch { status.textContent = "Could not disconnect. Try again."; }
});
})();
