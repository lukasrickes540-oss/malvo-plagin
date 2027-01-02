const { app, BrowserWindow, session, shell, ipcMain } = require("electron");
const { autoUpdater } = require("electron-updater");
const fs = require("fs");
const path = require("path");

const HOME = "https://malvo.eu/";
let manualUpdateTarget = null;
let downloadedUpdate = null;
let installingUpdate = false;

app.setAppUserModelId("eu.malvo.malvocord");

function focusMainWindow() {
  const win = BrowserWindow.getAllWindows()[0];
  if (!win || win.isDestroyed()) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

async function createWindow() {
  const win = new BrowserWindow({
    width: 1200, height: 800, minWidth: 400, minHeight: 500,
    backgroundColor: "#0b0913", autoHideMenuBar: true, title: "MalvoCord",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event, url) => {
    try {
      const { protocol } = new URL(url);
      if (protocol !== "https:" && protocol !== "http:") event.preventDefault();
    } catch {
      event.preventDefault();
    }
  });
  await win.loadURL(HOME);
}

function sendUpdateStatus(state, message, version = null) {
  const payload = JSON.stringify({ state, message, version });
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send("malvocord:update-status", payload);
  }
}

function installUpdateNow() {
  if (!downloadedUpdate || installingUpdate) return;
  installingUpdate = true;
  sendUpdateStatus("installing", `Installiere Update ${downloadedUpdate.version}…`, downloadedUpdate.version);
  setTimeout(() => autoUpdater.quitAndInstall(false, true), 900);
}

function startAutoUpdates() {
  if (!app.isPackaged) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on("update-available", info => {
    console.log(`[MalvoCord] Update ${info.version} wird geladen.`);
    sendUpdateStatus("downloading", `Update ${info.version} gefunden. Lade herunter…`, info.version);
  });
  autoUpdater.on("update-not-available", () => {
    sendUpdateStatus("current", "MalvoCord ist aktuell.");
    manualUpdateTarget = null;
  });
  autoUpdater.on("download-progress", progress => {
    sendUpdateStatus("downloading", `Update wird geladen: ${Math.round(progress.percent)} %`);
  });
  autoUpdater.on("update-downloaded", info => {
    downloadedUpdate = info;
    console.log(`[MalvoCord] Update ${info.version} ist bereit.`);
    sendUpdateStatus("ready", `Update ${info.version} ist bereit.`, info.version);
    if (manualUpdateTarget && !manualUpdateTarget.isDestroyed()) {
      manualUpdateTarget = null;
      installUpdateNow();
    } else {
      manualUpdateTarget = null;
    }
  });
  autoUpdater.on("error", error => {
    console.error("[MalvoCord] Updateprüfung fehlgeschlagen:", error.message);
    sendUpdateStatus("error", "Update fehlgeschlagen. Prüfe deine Internetverbindung.");
    manualUpdateTarget = null;
  });
  autoUpdater.checkForUpdatesAndNotify().catch(error => {
    console.error("[MalvoCord] Updateprüfung fehlgeschlagen:", error.message);
  });
}

ipcMain.on("malvocord:check-for-updates", event => {
  if (!app.isPackaged) {
    event.sender.send("malvocord:update-status", JSON.stringify({ state: "error", message: "Updates gibt es in der installierten App." }));
    return;
  }
  manualUpdateTarget = event.sender;
  if (downloadedUpdate) { manualUpdateTarget = null; installUpdateNow(); return; }
  sendUpdateStatus("checking", "Suche nach Updates…");
  autoUpdater.checkForUpdates().catch(error => {
    console.error("[MalvoCord] Manuelle Updateprüfung fehlgeschlagen:", error.message);
    sendUpdateStatus("error", "Updateprüfung fehlgeschlagen.");
    manualUpdateTarget = null;
  });
});

ipcMain.on("malvocord:install-update", () => installUpdateNow());

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", focusMainWindow);
  app.whenReady().then(async () => {
    const ext = app.isPackaged
      ? path.join(process.resourcesPath, "app.asar.unpacked", "malvocord")
      : path.join(__dirname, "malvocord");
    try {
      if (fs.existsSync(path.join(ext, "manifest.json"))) {
        const ses = session.defaultSession;
        await (ses.extensions ?? ses).loadExtension(ext);
      }
    } catch (err) {
      console.error("[MalvoCord] Erweiterung konnte nicht geladen werden:", err);
    }
    await createWindow();
    startAutoUpdates();
  }).catch(err => console.error("[MalvoCord]", err));
  app.on("window-all-closed", () => app.quit());
}
