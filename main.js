const { app, BrowserWindow, session, shell } = require("electron");
const { autoUpdater } = require("electron-updater");
const fs = require("fs");
const path = require("path");

const HOME = "https://malvo.eu/";

async function createWindow() {
  const win = new BrowserWindow({
    width: 1200, height: 800, minWidth: 400, minHeight: 500,
    backgroundColor: "#101014", autoHideMenuBar: true, title: "MalvoCord"
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) shell.openExternal(url);
    return { action: "deny" };
  });
  await win.loadURL(HOME);
}

function startAutoUpdates() {
  if (!app.isPackaged) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on("update-available", info => console.log(`[MalvoCord] Update ${info.version} wird geladen.`));
  autoUpdater.on("update-downloaded", info => console.log(`[MalvoCord] Update ${info.version} ist bereit und wird beim Beenden installiert.`));
  autoUpdater.on("error", error => console.error("[MalvoCord] Updateprüfung fehlgeschlagen:", error.message));
  autoUpdater.checkForUpdatesAndNotify().catch(error => {
    console.error("[MalvoCord] Updateprüfung fehlgeschlagen:", error.message);
  });
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => BrowserWindow.getAllWindows()[0]?.focus());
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
