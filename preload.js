
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("kaboomBrowser", {
    openTab: (url) => ipcRenderer.send("browser:open-tab", url),
    selectTab: (id) => ipcRenderer.send("browser:select-tab", id),
    closeTab: (id) => ipcRenderer.send("browser:close-tab", id),
    navigate: (url) => ipcRenderer.send("browser:navigate", url),
    back: () => ipcRenderer.send("browser:back"),
    forward: () => ipcRenderer.send("browser:forward"),
    refresh: () => ipcRenderer.send("browser:refresh"),
    home: () => ipcRenderer.send("browser:home"),
    setBounds: (bounds) => ipcRenderer.send("browser:set-bounds", bounds),

    onUpdate: (callback) => {
        ipcRenderer.on("browser:update", (_event, data) => callback(data));
    }
});
