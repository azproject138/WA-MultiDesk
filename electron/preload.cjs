const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("multiDesk", {
  listAccounts: () => ipcRenderer.invoke("accounts:list"),
  addAccount: (name) => ipcRenderer.invoke("accounts:add", name),
  removeAccount: (id) => ipcRenderer.invoke("accounts:remove", id),
  togglePin: (id) => ipcRenderer.invoke("accounts:toggle-pin", id),
  setViewsVisible: (visible) => ipcRenderer.invoke("views:set-visible", visible),
  openGithub: () => ipcRenderer.invoke("app:open-github"),
  getPrivacySettings: () => ipcRenderer.invoke("privacy:get"),
  setPrivacySettings: (settings) => ipcRenderer.invoke("privacy:set", settings),
  updateLayout: (layout) => ipcRenderer.invoke("layout:update", layout),
  reloadAccount: (id) => ipcRenderer.invoke("accounts:reload", id),
  logoutAccount: (id) => ipcRenderer.invoke("accounts:logout", id),
  onWindowResized: (callback) => {
    const listener = () => callback();
    ipcRenderer.on("window-resized", listener);
    return () => ipcRenderer.removeListener("window-resized", listener);
  }
});
