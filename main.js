const { app, BrowserWindow, session, shell } = require("electron");
const path = require("path");

const HOME = "https://malvo.eu/";

async function createWindow() {
  const win = new BrowserWindow({
    width: 1200, height: 800, minWidth: 400, minHeight: 500,
    backgroundColor: "#101014", autoHideMenuBar: true, title: "MalvoCord"
  });
  // Fremde Links im normalen Browser öffnen
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) shell.openExternal(url);
    return { action: "deny" };
  });
  await win.loadURL(HOME);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => BrowserWindow.getAllWindows()[0]?.focus());
  app.whenReady().then(async () => {
    // Dieselben Plugins wie in der Browser-Erweiterung laden
    const ext = path.join(__dirname, "malvocord");
    const ses = session.defaultSession;
    await (ses.extensions ?? ses).loadExtension(ext);
    await createWindow();
  }).catch(err => console.error("[MalvoCord]", err));
  app.on("window-all-closed", () => app.quit());
}
