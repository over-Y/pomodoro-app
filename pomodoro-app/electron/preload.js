const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  minimize: () => ipcRenderer.invoke("window-minimize"),
  close: () => ipcRenderer.invoke("window-close"),
  setAlwaysOnTop: (flag) => ipcRenderer.invoke("set-always-on-top", flag),
  getAlwaysOnTop: () => ipcRenderer.invoke("get-always-on-top"),
  updateTray: (data) => ipcRenderer.invoke("update-tray", data),
});
