const { ipcRenderer } = require("electron");

const requestAttribute = "data-malvocord-update-request";
const statusAttribute = "data-malvocord-update-status";

function watchRequests() {
  const root = document.documentElement;
  if (!root) return;
  const observer = new MutationObserver(() => {
    const request = root.getAttribute(requestAttribute);
    if (!request) return;
    root.removeAttribute(requestAttribute);
    if (request === "install") ipcRenderer.send("malvocord:install-update");
    else ipcRenderer.send("malvocord:check-for-updates");
  });
  observer.observe(root, { attributes: true, attributeFilter: [requestAttribute] });
}

if (document.documentElement) watchRequests();
else document.addEventListener("DOMContentLoaded", watchRequests, { once: true });

ipcRenderer.on("malvocord:update-status", (_event, status) => {
  document.documentElement?.setAttribute(statusAttribute, String(status));
});
