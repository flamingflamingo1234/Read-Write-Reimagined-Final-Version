const statusEl = document.getElementById("status");
// Chrome disconnects this port when its action popup is destroyed. Unlike
// unload/pagehide, this also works when Chrome dismisses the popup itself.
const popupLifecycle = chrome.runtime.connect({ name: "read-write-popup" });

document.getElementById("toggle-toolbar").addEventListener("click", async () => {
  statusEl.textContent = "Opening the toolbar…";
  const response = await chrome.runtime.sendMessage({ type: "TOGGLE_TOOLBAR" });
  statusEl.textContent = response?.ok
    ? response.message
    : response?.message || "Open a regular webpage and try again.";
});

document.getElementById("open-dashboard").addEventListener("click", async () => {
  const response = await chrome.runtime.sendMessage({ type: "OPEN_DASHBOARD" });
  if (!response?.ok) statusEl.textContent = response?.message || "Could not open the dashboard.";
});
