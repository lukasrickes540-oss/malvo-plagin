const { ipcRenderer } = require("electron");

const requestAttribute = "data-malvocord-update-request";
const statusAttribute = "data-malvocord-update-status";
const isMalvoPage = /(^|\.)malvo\.eu$/i.test(location.hostname);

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

if (isMalvoPage) {
  if (document.documentElement) watchRequests();
  else document.addEventListener("DOMContentLoaded", watchRequests, { once: true });

  let pendingStatus = null;
  const applyStatus = status => {
    const root = document.documentElement;
    if (root) root.setAttribute(statusAttribute, String(status));
    else pendingStatus = String(status);
  };
  ipcRenderer.on("malvocord:update-status", (_event, status) => applyStatus(status));
  document.addEventListener("DOMContentLoaded", () => {
    if (pendingStatus !== null && document.documentElement) {
      document.documentElement.setAttribute(statusAttribute, pendingStatus);
      pendingStatus = null;
    }
  }, { once: true });
}
