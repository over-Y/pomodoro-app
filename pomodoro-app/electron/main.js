const { app, BrowserWindow, ipcMain, Tray, Menu, nativeImage } = require("electron");
const path = require("path");

let mainWindow = null;
let tray = null;

// Generate a 16x16 tray icon with given RGB color
function makeTrayIcon(r, g, b) {
  const size = 16;
  const buf = Buffer.alloc(size * size * 4);
  const cx = size / 2, cy = size / 2, radius = 6;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      if (dx * dx + dy * dy <= radius * radius) {
        buf[idx] = r;
        buf[idx + 1] = g;
        buf[idx + 2] = b;
        buf[idx + 3] = 255;
      }
    }
  }
  return nativeImage.createFromBuffer(buf, { width: size, height: size });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 380,
    height: 520,
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.env.NODE_ENV !== "production") {
    mainWindow.loadURL("http://localhost:5173");
  } else {
    mainWindow.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }

  mainWindow.setVisibleOnAllWorkspaces(true);

  // ── Tray ──────────────────────────────────────────
  tray = new Tray(makeTrayIcon(255, 69, 58));
  const contextMenu = Menu.buildFromTemplate([
    {
      label: "显示/隐藏",
      click: () => mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show(),
    },
    { type: "separator" },
    {
      label: "退出",
      click: () => {
        app.isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setToolTip("番茄钟 — 准备开始");
  tray.setContextMenu(contextMenu);
  tray.on("click", () => {
    mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show();
  });

  // Minimize to tray instead of closing
  mainWindow.on("close", (e) => {
    if (!app.isQuitting) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
}

// ── IPC ─────────────────────────────────────────────
ipcMain.handle("window-minimize", () => mainWindow?.minimize());
ipcMain.handle("window-close", () => {
  app.isQuitting = true;
  mainWindow?.close();
});
ipcMain.handle("set-always-on-top", (_, flag) => {
  mainWindow?.setAlwaysOnTop(flag);
});
ipcMain.handle("get-always-on-top", () => mainWindow?.isAlwaysOnTop());

// Update tray tooltip and icon color from renderer
ipcMain.handle("update-tray", (_, data) => {
  if (!tray) return;
  const { tooltip, r, g, b } = data;
  tray.setToolTip(tooltip);
  tray.setImage(makeTrayIcon(r, g, b));
});

app.whenReady().then(() => {
  createWindow();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
