const { app, BrowserWindow, WebContentsView, ipcMain, session, shell } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const crypto = require("node:crypto");

// Keep the original v0.1.x data directory even though the visible product name changed.
// This preserves existing WhatsApp sessions when upgrading from WA MultiDesk v0.1.2.
app.setPath("userData", path.join(app.getPath("appData"), "wa-multidesk"));

const APP_URL = "https://web.whatsapp.com/";
// Electron appends its own product token to the default User-Agent. Some web
// clients reject embedded browsers based on that token, even when Chromium is
// recent enough. Advertise the actual bundled Chromium version as Chrome.
const CHROME_USER_AGENT = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome} Safari/537.36`;
const DATA_FILE = () => path.join(app.getPath("userData"), "accounts.json");

const PRIVACY_FILE = () => path.join(app.getPath("userData"), "privacy-settings.json");
const DEFAULT_PRIVACY = {
  enabled: false,
  blurNames: true,
  blurMessages: true,
  blurPreviews: true,
  blurAvatars: false,
  blurMedia: false,
  hoverReveal: true,
  intensity: 6
};
function readPrivacySettings() {
  try {
    const saved = JSON.parse(fs.readFileSync(PRIVACY_FILE(), "utf8"));
    return { ...DEFAULT_PRIVACY, ...(saved || {}) };
  } catch {
    return { ...DEFAULT_PRIVACY };
  }
}
let privacySettings = DEFAULT_PRIVACY;
function savePrivacySettings() {
  fs.mkdirSync(path.dirname(PRIVACY_FILE()), { recursive: true });
  fs.writeFileSync(PRIVACY_FILE(), JSON.stringify(privacySettings, null, 2), "utf8");
}
function privacyScript(settings) {
  return `(() => {
    const cfg = ${JSON.stringify(settings)};
    const styleId = "wa-multidesk-privacy-style";
    const old = document.getElementById(styleId);
    if (old) old.remove();
    document.querySelectorAll("[data-wamd-blur]").forEach(el => {
      el.removeAttribute("data-wamd-blur");
      el.style.removeProperty("filter");
      el.style.removeProperty("transition");
    });
    if (!cfg.enabled) return;
    const px = Math.max(2, Math.min(16, Number(cfg.intensity) || 6));
    const rules = [];
    const selectors = [];
    if (cfg.blurNames) selectors.push(
      '[data-testid="cell-frame-title"]',
      '[data-testid="conversation-info-header-chat-title"]',
      'header [title]'
    );
    if (cfg.blurMessages) selectors.push(
      '[data-testid="msg-container"] .selectable-text',
      '[data-testid="conversation-panel-messages"] .selectable-text',
      '[data-testid="conversation-panel-messages"] [data-pre-plain-text]'
    );
    if (cfg.blurPreviews) selectors.push(
      '[data-testid="last-msg-text"]',
      '[data-testid="last-msg-status"]',
      '[data-testid="cell-frame-secondary"]'
    );
    if (cfg.blurAvatars) selectors.push(
      '[data-testid="cell-frame-container"] img',
      'header [data-testid*="image"] img'
    );
    if (cfg.blurMedia) selectors.push(
      '[data-testid="msg-container"] img',
      '[data-testid="msg-container"] video',
      '[data-testid="media-url-provider"] img'
    );
    const selectorText = selectors.join(",");
    const style = document.createElement("style");
    style.id = styleId;
    style.textContent = selectorText.split(",").map(sel =>
      sel + '[data-wamd-blur="1"]{filter:blur(' + px + 'px)!important;transition:filter .16s ease!important;' +
      (cfg.hoverReveal ? 'cursor:default;' : '') + '}'
    ).join("\\n") + (cfg.hoverReveal
      ? selectorText.split(",").map(sel => sel + '[data-wamd-blur="1"]:hover{filter:none!important;}').join("\\n")
      : '');
    (document.head || document.documentElement).appendChild(style);
    const apply = () => {
      document.querySelectorAll(selectorText).forEach(el => {
        if (el.closest('[data-wamd-blur="1"]')) return;
        el.setAttribute("data-wamd-blur", "1");
      });
    };
    apply();
    if (window.__wamdPrivacyObserver) window.__wamdPrivacyObserver.disconnect();
    window.__wamdPrivacyObserver = new MutationObserver(apply);
    window.__wamdPrivacyObserver.observe(document.documentElement, {childList:true,subtree:true});
  })();`;
}
function applyPrivacyToView(view) {
  if (!view || view.webContents.isDestroyed()) return;
  view.webContents.executeJavaScript(privacyScript(privacySettings)).catch(() => {});
}


let mainWindow;
let splashWindow;
let accounts = [];
const views = new Map();
let currentLayout = { mode: "switch", selectedId: null, panelIds: [], rect: null };

function readAccounts() {
  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE(), "utf8"));
    // Backward-compatible migration: accounts created before v0.1.2 are unpinned.
    return Array.isArray(parsed)
      ? parsed.map((item) => ({ ...item, pinned: Boolean(item.pinned) }))
      : [];
  } catch {
    return [];
  }
}
function saveAccounts() {
  fs.mkdirSync(path.dirname(DATA_FILE()), { recursive: true });
  fs.writeFileSync(DATA_FILE(), JSON.stringify(accounts, null, 2), "utf8");
}
function publicAccounts() {
  return accounts.map(({ id, name, createdAt, pinned }) => ({
    id, name, createdAt, pinned: Boolean(pinned)
  }));
}
function validAccount(id) {
  return accounts.find((item) => item.id === id);
}
function safeRect(rect) {
  if (!rect || ![rect.x, rect.y, rect.width, rect.height].every(Number.isFinite)) return null;
  return {
    x: Math.max(0, Math.round(rect.x)),
    y: Math.max(0, Math.round(rect.y)),
    width: Math.max(0, Math.round(rect.width)),
    height: Math.max(0, Math.round(rect.height))
  };
}

function createAccountView(account) {
  if (views.has(account.id)) return views.get(account.id);

  const partition = `persist:wa-multidesk-${account.id}`;
  const ses = session.fromPartition(partition);
  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const origin = details?.requestingUrl || webContents.getURL();
    callback(permission === "notifications" && origin.startsWith("https://web.whatsapp.com"));
  });
  ses.setPermissionCheckHandler((webContents, permission, requestingOrigin) => {
    return permission === "notifications" && requestingOrigin.startsWith("https://web.whatsapp.com");
  });

  const view = new WebContentsView({
    webPreferences: {
      session: ses,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true
    }
  });

  // Set this before the first navigation so WhatsApp receives the Chrome-style
  // UA on its initial document request. The version comes from Electron's
  // bundled Chromium; it is not hard-coded or falsely upgraded.
  view.webContents.setUserAgent(CHROME_USER_AGENT, "id-ID,id,en-US,en");
  view.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  view.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith("https://web.whatsapp.com/")) event.preventDefault();
  });
  view.webContents.on("page-title-updated", (event) => event.preventDefault());
  view.webContents.on("did-finish-load", () => applyPrivacyToView(view));

  // WhatsApp Web uses the browser's native Notification API. Electron displays
  // those notifications through the operating system after permission is granted.
  view.webContents.on("new-window", (event) => event.preventDefault());

  mainWindow.contentView.addChildView(view);
  views.set(account.id, view);
  view.webContents.loadURL(APP_URL).catch((err) => {
    console.error(`Failed to load WhatsApp Web for ${account.name}:`, err);
  });
  return view;
}

function hideAllViews() {
  for (const view of views.values()) {
    view.setBounds({ x: 0, y: 0, width: 0, height: 0 });
  }
}
function applyLayout(layout) {
  currentLayout = {
    mode: layout?.mode === "grid" ? "grid" : "switch",
    selectedId: layout?.selectedId || null,
    panelIds: Array.isArray(layout?.panelIds) ? layout.panelIds.slice(0, 4) : [],
    rect: safeRect(layout?.rect)
  };

  if (!mainWindow || mainWindow.isDestroyed()) return;
  hideAllViews();
  const rect = currentLayout.rect;
  if (!rect || rect.width < 20 || rect.height < 20) return;

  if (currentLayout.mode === "switch") {
    const account = validAccount(currentLayout.selectedId);
    if (!account) return;
    const view = createAccountView(account);
    view.setBounds(rect);
    view.setVisible(true);
    return;
  }

  const selected = currentLayout.panelIds.map(validAccount).filter(Boolean).slice(0, 4);
  if (!selected.length) return;
  const gap = 8;
  const cols = selected.length === 1 ? 1 : 2;
  const rows = Math.ceil(selected.length / cols);
  const cellW = Math.floor((rect.width - gap * (cols - 1)) / cols);
  const cellH = Math.floor((rect.height - gap * (rows - 1)) / rows);

  selected.forEach((account, index) => {
    const view = createAccountView(account);
    const col = index % cols;
    const row = Math.floor(index / cols);
    view.setBounds({
      x: rect.x + col * (cellW + gap),
      y: rect.y + row * (cellH + gap),
      width: cellW,
      height: cellH
    });
    view.setVisible(true);
  });
}

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 560,
    height: 340,
    frame: false,
    transparent: false,
    resizable: false,
    movable: true,
    center: true,
    show: false,
    backgroundColor: "#0b1110",
    title: "WA MultiDesk by AzharyDev",
    alwaysOnTop: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  splashWindow.loadFile(path.join(__dirname, "splash.html"));
  splashWindow.once("ready-to-show", () => splashWindow.show());
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1050,
    minHeight: 680,
    backgroundColor: "#0b1110",
    title: "WA MultiDesk by AzharyDev",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  const startedAt = Date.now();
  const showMainWindow = () => {
    const remaining = Math.max(0, 1400 - (Date.now() - startedAt));
    setTimeout(() => {
      if (!mainWindow || mainWindow.isDestroyed()) return;
      mainWindow.show();
      if (splashWindow && !splashWindow.isDestroyed()) splashWindow.close();
      splashWindow = null;
    }, remaining);
  };

  if (!app.isPackaged) {
    mainWindow.loadURL("http://127.0.0.1:5173");
  } else {
    mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
  }
  mainWindow.once("ready-to-show", showMainWindow);

  mainWindow.on("resize", () => {
    mainWindow.webContents.send("window-resized");
  });
  mainWindow.on("closed", () => {
    for (const view of views.values()) view.webContents.close();
    views.clear();
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  accounts = readAccounts();
  privacySettings = readPrivacySettings();
  ipcMain.handle("accounts:list", () => publicAccounts());
  ipcMain.handle("privacy:get", () => ({ ...privacySettings }));
  ipcMain.handle("privacy:set", (_event, nextSettings) => {
    const next = nextSettings && typeof nextSettings === "object" ? nextSettings : {};
    privacySettings = {
      enabled: Boolean(next.enabled),
      blurNames: Boolean(next.blurNames),
      blurMessages: Boolean(next.blurMessages),
      blurPreviews: Boolean(next.blurPreviews),
      blurAvatars: Boolean(next.blurAvatars),
      blurMedia: Boolean(next.blurMedia),
      hoverReveal: Boolean(next.hoverReveal),
      intensity: Math.max(2, Math.min(16, Number(next.intensity) || 6))
    };
    savePrivacySettings();
    for (const view of views.values()) applyPrivacyToView(view);
    return { ...privacySettings };
  });

  ipcMain.handle("accounts:add", (_event, name) => {
    const cleanName = String(name || "").trim().slice(0, 32);
    if (!cleanName) throw new Error("Nama akun wajib diisi.");
    const account = {
      id: crypto.randomUUID(),
      name: cleanName,
      createdAt: new Date().toISOString()
    };
    accounts.push(account);
    saveAccounts();
    return publicAccounts();
  });

  ipcMain.handle("accounts:toggle-pin", (_event, id) => {
    const account = validAccount(id);
    if (!account) return publicAccounts();
    account.pinned = !account.pinned;
    saveAccounts();
    return publicAccounts();
  });

  ipcMain.handle("views:set-visible", (_event, visible) => {
    if (!visible) {
      hideAllViews();
      return true;
    }
    applyLayout(currentLayout);
    return true;
  });

  ipcMain.handle("accounts:remove", async (_event, id) => {
    const account = validAccount(id);
    if (!account) return publicAccounts();
    const view = views.get(id);
    if (view) {
      mainWindow.contentView.removeChildView(view);
      view.webContents.close();
      views.delete(id);
    }
    const ses = session.fromPartition(`persist:wa-multidesk-${id}`);
    await ses.clearStorageData();
    await ses.clearCache();
    accounts = accounts.filter((item) => item.id !== id);
    saveAccounts();
    if (currentLayout.selectedId === id) currentLayout.selectedId = accounts[0]?.id || null;
    currentLayout.panelIds = currentLayout.panelIds.filter((item) => item !== id);
    return publicAccounts();
  });

  ipcMain.handle("app:open-github", async () => {
    await shell.openExternal("https://github.com/azproject138");
    return true;
  });

  ipcMain.handle("layout:update", (_event, layout) => {
    applyLayout(layout);
    return true;
  });

  ipcMain.handle("accounts:reload", (_event, id) => {
    const account = validAccount(id);
    if (!account) return false;
    const view = createAccountView(account);
    view.webContents.reload();
    return true;
  });

  ipcMain.handle("accounts:logout", async (_event, id) => {
    const account = validAccount(id);
    if (!account) return false;
    const view = views.get(id);
    if (view) view.webContents.loadURL(APP_URL);
    return true;
  });

  createSplashWindow();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
