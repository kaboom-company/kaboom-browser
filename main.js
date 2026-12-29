
const { app, BrowserWindow, Menu, WebContentsView, ipcMain } = require("electron");
const path = require("path");

let win;
let tabs = [];
let activeTab = null;
let nextTabId = 1;
let browserBounds = { x: 0, y: 113, width: 1200, height: 687 };

const HOME_URL = "kaboom-home";

function isSafeUrl(value) {
    try {
        const parsed = new URL(value);
        return parsed.protocol === "https:" || parsed.protocol === "http:";
    } catch {
        return false;
    }
}

function sendUpdate() {
    if (!win || win.isDestroyed()) return;

    win.webContents.send("browser:update", {
        tabs: tabs.map(tab => ({
            id: tab.id,
            title: tab.title,
            url: tab.url,
            loading: tab.loading
        })),
        activeTab
    });
}

function showActiveTab() {
    const tab = tabs.find(item => item.id === activeTab);

    for (const item of tabs) {
        if (item.view) {
            win.contentView.removeChildView(item.view);
        }
    }

    if (tab && tab.view) {
        win.contentView.addChildView(tab.view);
        tab.view.setBounds(browserBounds);
    }

    sendUpdate();
}

function createTab(url = HOME_URL) {
    const id = nextTabId++;

    const tab = {
        id,
        title: "New Tab",
        url,
        loading: false,
        view: null
    };

    if (url !== HOME_URL) {
        if (!isSafeUrl(url)) return;

        const view = new WebContentsView({
            webPreferences: {
                nodeIntegration: false,
                contextIsolation: true,
                sandbox: true
            }
        });

        tab.view = view;

        view.webContents.setWindowOpenHandler(({ url }) => {
            if (isSafeUrl(url)) createTab(url);
            return { action: "deny" };
        });

        view.webContents.on("will-navigate", (event, targetUrl) => {
            if (!isSafeUrl(targetUrl)) event.preventDefault();
        });

        view.webContents.on("page-title-updated", (_event, title) => {
            tab.title = title || "New Tab";
            sendUpdate();
        });

        view.webContents.on("did-navigate", (_event, targetUrl) => {
            tab.url = targetUrl;
            sendUpdate();
        });

        view.webContents.on("did-navigate-in-page", (_event, targetUrl) => {
            tab.url = targetUrl;
            sendUpdate();
        });

        view.webContents.on("did-start-loading", () => {
            tab.loading = true;
            sendUpdate();
        });

        view.webContents.on("did-stop-loading", () => {
            tab.loading = false;
            sendUpdate();
        });

        view.webContents.loadURL(url).catch(() => {});
    }

    tabs.push(tab);
    activeTab = id;
    showActiveTab();
}

function closeTab(id) {
    const index = tabs.findIndex(tab => tab.id === id);
    if (index === -1) return;

    const tab = tabs[index];

    if (tab.view) {
        win.contentView.removeChildView(tab.view);
        tab.view.webContents.close();
    }

    tabs.splice(index, 1);

    if (tabs.length === 0) {
        createTab();
        return;
    }

    if (activeTab === id) {
        activeTab = tabs[Math.max(0, index - 1)].id;
    }

    showActiveTab();
}

function getActiveTab() {
    return tabs.find(tab => tab.id === activeTab);
}

function createWindow() {
    win = new BrowserWindow({
        width: 1200,
        height: 800,
        minWidth: 800,
        minHeight: 600,
        title: "Kaboom Browser",
        backgroundColor: "#FFFFFF",

        webPreferences: {
            preload: path.join(__dirname, "preload.js"),
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true
        }
    });

    win.loadFile("index.html");

    win.webContents.setWindowOpenHandler(({ url }) => {
        if (isSafeUrl(url)) createTab(url);
        return { action: "deny" };
    });

    win.webContents.on("did-finish-load", () => {
        createTab();
    });

    win.on("resize", () => {
        const tab = getActiveTab();
        if (tab && tab.view) tab.view.setBounds(browserBounds);
    });
}

ipcMain.on("browser:open-tab", (_event, url) => {
    if (url === HOME_URL || isSafeUrl(url)) createTab(url);
});

ipcMain.on("browser:select-tab", (_event, id) => {
    if (tabs.some(tab => tab.id === id)) {
        activeTab = id;
        showActiveTab();
    }
});

ipcMain.on("browser:close-tab", (_event, id) => closeTab(id));

ipcMain.on("browser:navigate", (_event, value) => {
    const tab = getActiveTab();
    if (!tab) return;

    let url = String(value || "").trim();
    if (!url) return;

    if (!/^https?:\/\//i.test(url)) {
        if (url.includes(".") && !url.includes(" ")) {
            url = "https://" + url;
        } else {
url = "https://kaboom-company.github.io/kaboom-search/?q=" + encodeURIComponent(url);        }
    }

    if (!isSafeUrl(url)) return;

    if (!tab.view) {
        tab.view = new WebContentsView({
            webPreferences: {
                nodeIntegration: false,
                contextIsolation: true,
                sandbox: true
            }
        });

        tab.view.webContents.on("will-navigate", (event, targetUrl) => {
            if (!isSafeUrl(targetUrl)) event.preventDefault();
        });

        tab.view.webContents.setWindowOpenHandler(({ url }) => {
            if (isSafeUrl(url)) createTab(url);
            return { action: "deny" };
        });
    }

    tab.url = url;
    tab.view.webContents.loadURL(url).catch(() => {});
    showActiveTab();
});

ipcMain.on("browser:back", () => {
    const tab = getActiveTab();
    if (tab?.view?.webContents.canGoBack()) tab.view.webContents.goBack();
});

ipcMain.on("browser:forward", () => {
    const tab = getActiveTab();
    if (tab?.view?.webContents.canGoForward()) tab.view.webContents.goForward();
});

ipcMain.on("browser:refresh", () => {
    const tab = getActiveTab();
    if (tab?.view) tab.view.webContents.reload();
});

ipcMain.on("browser:home", () => {
    const tab = getActiveTab();
    if (!tab) return;

    if (tab.view) {
        win.contentView.removeChildView(tab.view);
        tab.view.webContents.close();
        tab.view = null;
    }

    tab.url = HOME_URL;
    tab.title = "Kaboom Search";
    showActiveTab();
});

ipcMain.on("browser:set-bounds", (_event, bounds) => {
    if (
        !bounds ||
        ![bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isFinite)
    ) return;

    browserBounds = {
        x: Math.round(bounds.x),
        y: Math.round(bounds.y),
        width: Math.max(0, Math.round(bounds.width)),
        height: Math.max(0, Math.round(bounds.height))
    };

    const tab = getActiveTab();
    if (tab?.view) tab.view.setBounds(browserBounds);
});

app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    createWindow();

    app.on("activate", () => {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
});
