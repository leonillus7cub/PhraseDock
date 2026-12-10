const { app, BrowserWindow, ipcMain, clipboard, dialog, globalShortcut, screen, Tray, Menu, nativeImage, nativeTheme, shell } = require('electron')
const path = require('path')
const fs = require('fs')
const XLSX = require('xlsx')
const { Store, uid } = require('./store')
const { parseRows, readSheet, writeSheet } = require('./excel')
const updater = require('./updater')
const { Helper, listRunningApps } = require('./helper')

if (!app.requestSingleInstanceLock()) app.quit()

const DEV_URL = process.env.DEV_URL
const ICON = path.join(__dirname, 'icon.png')

let store, helper, dock, handle, settingsWin, tray
let activeCategoryId = null // reported by the dock window, used by F1-F10
let hotkeysOn = false
let lastB = new WeakMap()
let open = true // is the panel expanded (true) or collapsed to the » tab (false)?
let handleSide = ''
let trayShown = false // panel opened (tray or tab) while no chat app is in front: keep it showing
let trayHidden = false // hidden from the tray: show nothing until a chat app is in front again
let away = false // no chat app is in front, so the tab waits where we last docked
let lastAnchor = null
let menuOpen = false // a native right-click menu is showing: Windows moves the foreground, don't treat that as 'left the app'
let missTicks = 0 // consecutive ticks where the front app wasn't one of ours
let lastTargetHwnd = '' // the chat app window we were last docked to
const HANDLE_W = 22
const HANDLE_H = 52

// ---------- windows ----------
function load(win, route) {
  if (DEV_URL) win.loadURL(`${DEV_URL}#/${route}`)
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), { hash: `/${route}` })
}

function createDock() {
  const s = store.settings
  dock = new BrowserWindow({
    width: Math.min(700, Math.max(260, Number(s.dockWidth) || 340)),
    height: 760,
    minWidth: 260,
    minHeight: 300,
    frame: false,
    show: false,
    icon: ICON,
    backgroundColor: themeBg(s.theme),
    alwaysOnTop: true,
    // IMPORTANT: a non-focusable window never steals focus, so the app you were typing in
    // stays the active one and our Ctrl+V lands there. The page asks for focus only while
    // you're typing in one of our own inputs (see win:focusable below).
    focusable: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  })
  load(dock, 'dock')
  open = !s.hideOnStartup
  dock.once('ready-to-show', () => {
    // docked mode is shown/hidden by tick(); only the free-floating mode shows itself
    if (s.dockPosition === 'off' && !s.hideOnStartup) dock.showInactive()
  })
  // resizing with the window's own edge (native) also counts: remember the width
  dock.on('resized', () => {
    const w = dock.getBounds().width
    if (w !== store.settings.dockWidth) store.update({ settings: { dockWidth: w } })
  })
  dock.on('minimize', () => dock.setSkipTaskbar(store.settings.hideTaskbarWhenMinimized))
  dock.on('restore', () => dock.setSkipTaskbar(false))
  dock.on('closed', () => (dock = null))
}

// The small blue tab stuck to the side of the target app. Click it to open/close the panel.
function createHandle() {
  handle = new BrowserWindow({
    width: HANDLE_W,
    height: HANDLE_H,
    frame: false,
    transparent: true,
    show: false,
    resizable: false,
    movable: false,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    focusable: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  })
  // highest level: also above the taskbar and ordinary always-on-top windows
  handle.setAlwaysOnTop(true, 'screen-saver')
  load(handle, 'handle')
  handle.on('closed', () => (handle = null))
}

// first-paint window colour per theme (the page then applies its own CSS variables)
const THEME_BG = { dark: '#0e1520', light: '#f3f5f9', midnight: '#000000', nord: '#2e3440', forest: '#0f1a14', rose: '#fdf2f5', sepia: '#f4ecd8' }
function themeBg(theme) {
  if (theme === 'system') return nativeTheme.shouldUseDarkColors ? THEME_BG.dark : THEME_BG.light
  return THEME_BG[theme] || THEME_BG.dark
}

function openSettings(tab) {
  if (settingsWin && !settingsWin.isDestroyed()) {
    settingsWin.setAlwaysOnTop(true, 'screen-saver')
    settingsWin.show()
    settingsWin.focus()
    return
  }
  settingsWin = new BrowserWindow({
    width: 780,
    height: 800,
    minWidth: 640,
    minHeight: 520,
    icon: ICON,
    backgroundColor: themeBg(store.settings.theme),
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#8a97a8', height: 32 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  })
  // above everything, including the dock and other always-on-top windows
  settingsWin.setAlwaysOnTop(true, 'screen-saver')
  load(settingsWin, 'settings')
  settingsWin.on('closed', () => (settingsWin = null))
}

function showDock() {
  if (!dock) return
  open = true
  trayHidden = false
  if (dock.isMinimized()) dock.restore()
  if (store.settings.dockPosition === 'off') dock.showInactive()
  else tick()
}

function dockVisible() {
  return !!dock && !dock.isDestroyed() && dock.isVisible() && !dock.isMinimized()
}
function showFromTray() {
  if (!dock) return
  open = true
  trayShown = true
  trayHidden = false
  lastAnchor = null // opened from the tray: park at the screen edge
  if (dock.isMinimized()) dock.restore()
  if (store.settings.dockPosition === 'off') dock.showInactive()
  else tick()
}
function hideFromTray() {
  trayShown = false
  trayHidden = true
  open = false
  dock?.hide()
  handle?.hide()
}
const toggleFromTray = () => (dockVisible() ? hideFromTray() : showFromTray())

function createTray() {
  tray = new Tray(nativeImage.createFromPath(ICON).resize({ width: 16, height: 16 }))
  tray.setToolTip('PhraseDock - click to show / hide')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Show / hide PhraseDock', click: toggleFromTray },
      { label: 'Settings', click: () => openSettings() },
      { type: 'separator' },
      { label: 'Quit PhraseDock', click: () => app.quit() },
    ])
  )
  tray.on('click', toggleFromTray)
}

// ---------- docking ----------
function put(win, bounds) {
  const key = JSON.stringify(bounds)
  if (!win || lastB.get(win) === key) return
  lastB.set(win, key)
  win.setBounds(bounds)
}

// Where should we attach? Returns:
//   { rect, inside }  rect in DIP. inside=true means "inside this rect" (screen edge),
//                     false means "outside it" (hugging an app window)
//   null              the app in front is not one of ours -> hide the panel, keep the tab
//   undefined         can't tell right now (our own window is in front) -> change nothing
//   'popup'           another app's right-click menu is in front -> get the tab out of its way
const BROWSER_PROCS = ['chrome', 'msedge', 'firefox', 'brave', 'opera', 'vivaldi', 'chromium', 'bitbrowser']
const CHAT_TITLE = /messenger|facebook|meta business|business suite|inbox|whatsapp|telegram|instagram|zalo|line|wechat|tiktok|shopee|lazada|gmail|outlook|slack|discord|chat|message|mail/i
async function anchor() {
  const apps = store.settings.dockApps.filter((a) => a.enabled).map((a) => a.name)
  if (!apps.length) return { rect: screen.getPrimaryDisplay().workArea, inside: true }
  const fg = await helper.foreground()
  if (!fg) return undefined
  if (fg.pid === process.pid) return undefined
  // a menu is not the app's window: docking to it would put the tab beside (and over) the menu
  if (fg.popup) return 'popup'
  // '*' = universal attach: follow whatever app is in front, except the desktop / taskbar / start menu
  const SHELL = ['explorer', 'searchhost', 'startmenuexperiencehost', 'shellexperiencehost', 'searchapp', 'lockapp']
  // browsers can be limited to chat-looking pages (tab title is part of the window title)
  if (store.settings.browserChatOnly && BROWSER_PROCS.includes(fg.proc) && !CHAT_TITLE.test(fg.title || '')) return null
  const matches = apps.includes(fg.proc) || (apps.includes('*') && !SHELL.includes(fg.proc))
  if (!matches) return null
  lastTargetHwnd = fg.hwnd
  return { rect: screen.screenToDipRect(null, fg.rect), inside: false }
}

function pushHandleSide(side) {
  if (side === handleSide || !handle) return
  handleSide = side
  handle.webContents.send('handle:side', { side, open })
}

// Windows can leave a window flagged "always on top" while it actually sits behind normal windows,
// and another topmost window can cover it. Switching the flag off and on re-inserts the tab at the top.
// None of these calls take keyboard focus.
function raiseHandle() {
  handle.setAlwaysOnTop(false)
  handle.setAlwaysOnTop(true, 'screen-saver')
  handle.moveTop()
}

async function tick() {
  if (!dock || dock.isDestroyed() || !handle) return
  const s = store.settings
  syncHotkeys()
  if (s.dockPosition === 'off') return handle.hide() // free-floating panel, no tab
  if (menuOpen) return
  let a = await anchor()
  if (a === 'popup') return handle.hide() // the panel stays where it is
  // only after the popup check, or the tab would jump in front of the menu
  if (handle.isVisible()) raiseHandle()
  if (a === undefined) return
  away = a === null
  if (away) {
    // brief focus changes (menus, alt-tab flicker, taskbar) shouldn't make the panel blink away
    if (!trayShown && ++missTicks < 2) return
    if (trayHidden) {
      dock.hide()
      handle.hide()
      return
    }
    a = lastAnchor || { rect: screen.getPrimaryDisplay().workArea, inside: true }
  } else {
    lastAnchor = a
    trayShown = false // a chat app is in front again: normal docking takes over
    trayHidden = false
    missTicks = 0
  }
  // in another app the panel shows only if you asked for it there; otherwise just the tab
  const expanded = open && (!away || trayShown)
  const side = s.dockPosition
  pushHandleSide(side)
  const left = side === 'left'
  const wa = screen.getDisplayMatching(a.rect).workArea
  const clamp = (x, w) => Math.min(Math.max(x, wa.x), wa.x + wa.width - w)
  const r = a.rect

  if (expanded) {
    handle.hide()
    const w = dock.getBounds().width
    const x = a.inside ? (left ? r.x : r.x + r.width - w) : left ? r.x - w : r.x + r.width
    put(dock, { x: clamp(x, w), y: r.y, width: w, height: r.height })
    if (!dock.isVisible()) dock.showInactive()
  } else {
    dock.hide()
    const x = a.inside ? (left ? r.x : r.x + r.width - HANDLE_W) : left ? r.x - HANDLE_W : r.x + r.width
    put(handle, { x: clamp(x, HANDLE_W), y: r.y + 36, width: HANDLE_W, height: HANDLE_H })
    if (!handle.isVisible()) {
      handle.showInactive()
      raiseHandle()
    }
  }
}

// ---------- sending ----------
function expandVariables(text) {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return text
    .replace(/\{date\}/gi, `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`)
    .replace(/\{time\}/gi, `${pad(d.getHours())}:${pad(d.getMinutes())}`)
    .replace(/\{clipboard\}/gi, () => clipboard.readText())
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const imagesDir = () => path.join(app.getPath('userData'), 'images')
const imagePath = (name) => path.join(imagesDir(), path.basename(String(name || '')))

async function sendText(raw, imageName) {
  const s = store.settings
  // If our own window is holding the keyboard (search box, editor...), a paste would land in
  // the dock and look like "nothing happened". Hand focus back to the chat app first.
  let fg = await helper.foreground()
  if (fg && fg.pid === process.pid && lastTargetHwnd) {
    await helper.call('focus ' + lastTargetHwnd)
    await sleep(120)
    fg = await helper.foreground()
  }
  if (fg && fg.pid === process.pid) return { error: 'Click the chat box in the app first, then try again.' }

  const text = expandVariables(raw || '')
  const previous = s.restoreClipboard ? clipboard.readText() : null
  const img = imageName && fs.existsSync(imagePath(imageName)) ? nativeImage.createFromPath(imagePath(imageName)) : null
  if (img && !img.isEmpty()) {
    // image first; the text (if any) is pasted next, which lands in the chat app's caption box
    clipboard.writeImage(img)
    await sleep(120)
    await helper.call('paste')
    if (text.trim()) {
      await sleep(900) // let the app open its image preview
      clipboard.writeText(text)
      await sleep(60)
      await helper.call('paste')
    }
  } else {
    clipboard.writeText(text)
    await sleep(40) // let the clipboard settle before the target app asks for it
    await helper.call('paste')
  }
  if (s.pressEnterAfterSend) {
    await sleep(150)
    await helper.call('enter')
  }
  // Some apps (Qt/Telegram) read the clipboard a moment AFTER Ctrl+V; restoring too early pastes the old text.
  if (previous !== null) setTimeout(() => clipboard.writeText(previous), 1500)
  return { ok: true }
}

// ---------- F1-F10 hotkeys ----------
const FKEYS = Array.from({ length: 10 }, (_, i) => `F${i + 1}`)

function syncHotkeys() {
  const s = store.settings
  const want = s.hotkeysEnabled && (s.hotkeysGlobal || (dock && dock.isVisible()))
  if (want === hotkeysOn) return
  hotkeysOn = want
  if (!want) return globalShortcut.unregisterAll()
  FKEYS.forEach((key, i) => {
    globalShortcut.register(key, () => {
      const cat = store.get().categories.find((c) => c.id === activeCategoryId)
      const phrase = cat && cat.phrases[i]
      if (!phrase) return
      if (s.hotkeysPreview && dock) dock.webContents.send('preview', expandVariables(phrase.text))
      sendText(phrase.text)
    })
  })
}

function applySettingsSideEffects() {
  const s = store.settings
  app.setLoginItemSettings({ openAtLogin: !!s.startOnBoot })
  lastB = new WeakMap() // force a re-place on the next tick
  handleSide = ''
  if (store.settings.dockPosition === 'off' && dock) dock.showInactive()
  hotkeysOn = !hotkeysOn // force syncHotkeys to re-evaluate
  globalShortcut.unregisterAll()
  hotkeysOn = false
  tick()
}

function broadcast(channel, payload, exceptId) {
  BrowserWindow.getAllWindows().forEach((w) => {
    if (w.webContents.id !== exceptId) w.webContents.send(channel, payload)
  })
}

// ---------- backup / import / export ----------
const isValidCategories = (c) =>
  Array.isArray(c) && c.every((x) => x && typeof x.name === 'string' && Array.isArray(x.phrases))

function normalizeCategories(cats) {
  return cats.map((c) => ({
    id: c.id || uid(),
    name: String(c.name),
    phrases: c.phrases.map((p) => ({
      id: p.id || uid(),
      text: String(typeof p === 'string' ? p : p.text ?? ''),
      title: p.title ? String(p.title) : '',
      color: p.color ? String(p.color) : '',
      image: p.image ? String(p.image) : '',
    })),
  }))
}

// Give the keyboard back to the chat app and make sure it stuck (Windows sometimes parks focus on the
// desktop/taskbar for a moment after one of our menus or windows closes).
let refocusing = null
function refocusTarget() {
  if (!refocusing) refocusing = doRefocus().finally(() => (refocusing = null))
  return refocusing
}
async function doRefocus() {
  if (!lastTargetHwnd) return
  for (let i = 0; i < 4; i++) {
    await helper.call('focus ' + lastTargetHwnd)
    await new Promise((r) => setTimeout(r, 70))
    const fg = await helper.foreground()
    if (!fg || String(fg.hwnd) === String(lastTargetHwnd)) return
  }
}

// ---------- native context menu ----------
// A native menu is its own top-level window, so it can extend outside the narrow dock window
// (a menu drawn in HTML would be clipped at the dock's edge) and it is always on top.
const swatchCache = new Map()
function swatch(hex) {
  if (swatchCache.has(hex)) return swatchCache.get(hex)
  const size = 14
  const buf = Buffer.alloc(size * size * 4)
  const [r, g, b] = hex ? [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) : [0, 0, 0]
  const c = (size - 1) / 2
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - c, y - c)
      const o = (y * size + x) * 4
      if (d > 6.5) continue // transparent outside the circle
      const ring = d > 5.3 // thin outline so white / gray stay visible on any menu theme
      const empty = !hex // "no color" = outline only
      if (empty && !ring) continue
      const [pr, pg, pb] = ring ? [128, 138, 150] : [r, g, b]
      buf[o] = pb; buf[o + 1] = pg; buf[o + 2] = pr; buf[o + 3] = 255 // BGRA
    }
  }
  const img = nativeImage.createFromBitmap(buf, { width: size, height: size })
  swatchCache.set(hex, img)
  return img
}

function registerIpc() {
  // items: [{ id?, label, disabled?, checked?, color?, children? }]  ->  resolves to the picked id (or null)
  ipcMain.handle('menu:show', (e, items) => {
    const win = BrowserWindow.fromWebContents(e.sender)
    return new Promise((resolve) => {
      menuOpen = true
      let done = false
      const finish = async (id) => {
        if (done) return
        done = true
        menuOpen = false
        missTicks = 0
        // the menu left the foreground on some other window; give it back to the chat app
        await refocusTarget()
        resolve(id)
      }
      const build = (list) =>
        list.map((it) => {
          if (it.children) return { label: it.label, enabled: !it.disabled, submenu: build(it.children) }
          const o = { label: it.label, enabled: !it.disabled, click: () => finish(it.id) }
          if ('color' in it) {
            o.icon = swatch(it.color)
            if (it.checked) o.label = '✓  ' + it.label
          } else if (it.checked) {
            o.type = 'checkbox'
            o.checked = true
          }
          return o
        })
      Menu.buildFromTemplate(build(items)).popup({
        window: win,
        // fires when the menu closes; give a chosen item's click a moment to resolve first
        callback: () => setTimeout(() => finish(null), 80),
      })
    })
  })

  ipcMain.handle('data:get', () => store.get())

  ipcMain.handle('data:update', (e, partial) => {
    const sideEffects = !!partial.settings
    store.update(partial)
    broadcast('data:changed', store.get(), e.sender.id)
    if (sideEffects) applySettingsSideEffects()
    return true
  })

  ipcMain.handle('phrase:send', (e, text, image) => sendText(text, image))

  // ---- phrase images: copied into the app's data folder so they survive the original being moved
  const saveImage = (img, ext = 'png') => {
    fs.mkdirSync(imagesDir(), { recursive: true })
    const name = uid() + '.' + ext
    fs.writeFileSync(imagePath(name), ext === 'png' ? img.toPNG() : img.toJPEG(92))
    return name
  }
  ipcMain.handle('image:pick', async (e) => {
    const r = await dialog.showOpenDialog(BrowserWindow.fromWebContents(e.sender), {
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp'] }],
    })
    if (r.canceled || !r.filePaths[0]) return null
    const img = nativeImage.createFromPath(r.filePaths[0])
    if (img.isEmpty()) return { error: 'Could not read that image.' }
    return { name: saveImage(img) }
  })
  ipcMain.handle('image:fromClipboard', () => {
    const img = clipboard.readImage()
    return img.isEmpty() ? null : { name: saveImage(img) }
  })
  ipcMain.handle('image:thumb', (e, name) => {
    try {
      const img = nativeImage.createFromPath(imagePath(name))
      if (img.isEmpty()) return ''
      const { width } = img.getSize()
      return (width > 360 ? img.resize({ width: 360 }) : img).toDataURL()
    } catch {
      return ''
    }
  })
  ipcMain.on('state:activeCategory', (e, id) => (activeCategoryId = id))

  ipcMain.on('win:minimize', (e) => {
    // docked panels collapse to the tab instead of minimizing to the taskbar
    if (store.settings.dockPosition !== 'off' && BrowserWindow.fromWebContents(e.sender) === dock) {
      open = false
      return tick()
    }
    BrowserWindow.fromWebContents(e.sender)?.minimize()
  })
  ipcMain.on('dock:toggle', () => {
    // in another app the tab can be showing while `open` is still true: a click must open, not close
    if (away && !trayShown) open = trayShown = true
    else open = !open
    tick()
  })
  // drag the panel's outer edge: renderer sends the wanted width, we resize and re-dock at once
  ipcMain.on('dock:setWidth', (e, w, save) => {
    if (!dock || dock.isDestroyed()) return
    const width = Math.min(700, Math.max(260, Math.round(Number(w) || 340)))
    const b = dock.getBounds()
    if (width !== b.width) {
      dock.setBounds({ ...b, width })
      lastB.delete(dock)
      if (store.settings.dockPosition !== 'off') tick()
    }
    // saved on every change (the store batches writes), so it persists even if the drag's release is missed
    if (width !== store.settings.dockWidth) store.update({ settings: { dockWidth: width } })
  })

  ipcMain.on('dock:close', () => {
    open = false
    tick()
  })
  ipcMain.handle('handle:side', () => ({ side: store.settings.dockPosition, open }))
  ipcMain.on('win:openSettings', () => openSettings())
  ipcMain.on('win:togglePin', (e) => {
    const w = BrowserWindow.fromWebContents(e.sender)
    w.setAlwaysOnTop(!w.isAlwaysOnTop())
    e.returnValue = w.isAlwaysOnTop()
  })
  ipcMain.on('win:focusable', async (e, on) => {
    const w = BrowserWindow.fromWebContents(e.sender)
    if (!w || w === settingsWin) return
    // repeated calls (every click in a field sends one) must not toggle the window style again
    if (on && w.isFocusable() && w.isFocused()) return
    if (!on && !w.isFocusable()) return
    if (on) {
      w.setFocusable(true)
      w.focus()
      // Electron's focus() is sometimes refused while another app owns the foreground; take it explicitly
      if (!w.isFocused()) await helper.call('focus ' + w.getNativeWindowHandle().readUInt32LE(0))
      return
    }
    // We were holding the keyboard (search box, editor). Hand it back to the chat app BEFORE becoming
    // unfocusable, otherwise Windows picks some other window (the desktop) and the dock hides.
    missTicks = 0
    await refocusTarget()
    w.setFocusable(false)
    // turning off focusability can make Windows activate yet another window; make sure the chat app still has it
    await refocusTarget()
    missTicks = 0
  })

  ipcMain.handle('apps:running', () => listRunningApps())

  ipcMain.handle('backup:exportJson', async () => {
    const r = await dialog.showSaveDialog(settingsWin || dock, {
      defaultPath: 'phrasedock-backup.pdbak',
      filters: [{ name: 'PhraseDock backup', extensions: ['pdbak'] }],
    })
    if (r.canceled) return { canceled: true }
    fs.writeFileSync(r.filePath, JSON.stringify({ version: 1, ...store.get() }, null, 2))
    return { ok: true, file: r.filePath }
  })

  // Danger zone: remove every category, phrase and stored image. Settings are kept.
  ipcMain.handle('data:wipe', () => {
    store.update({ categories: [] })
    try {
      fs.rmSync(imagesDir(), { recursive: true, force: true })
    } catch {}
    store.flush()
    broadcast('data:changed', store.get())
    return { ok: true }
  })

  ipcMain.handle('backup:importJson', async (e) => {
    const r = await dialog.showOpenDialog(settingsWin || dock, {
      filters: [{ name: 'PhraseDock backup', extensions: ['pdbak', 'json'] }],
      properties: ['openFile'],
    })
    if (r.canceled) return { canceled: true }
    try {
      const data = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'))
      if (!isValidCategories(data.categories)) throw new Error('Not a PhraseDock backup')
      store.update({ categories: normalizeCategories(data.categories), settings: data.settings })
      broadcast('data:changed', store.get())
      applySettingsSideEffects()
      return { ok: true, count: data.categories.length }
    } catch (err) {
      return { error: err.message }
    }
  })

  ipcMain.handle('backup:exportExcel', async () => {
    const r = await dialog.showSaveDialog(settingsWin || dock, {
      defaultPath: 'phrasedock.xlsx',
      filters: [{ name: 'Excel', extensions: ['xlsx'] }],
    })
    if (r.canceled) return { canceled: true }
    return { ok: true, count: writeSheet(r.filePath, store.get().categories) }
  })

  ipcMain.handle('backup:importExcel', async () => {
    const r = await dialog.showOpenDialog(settingsWin || dock, {
      filters: [{ name: 'Excel', extensions: ['xlsx', 'xls', 'csv'] }],
      properties: ['openFile'],
    })
    if (r.canceled) return { canceled: true }
    try {
      const parsed = parseRows(readSheet(r.filePaths[0]))
      const cats = store.get().categories.map((c) => ({ ...c, phrases: [...c.phrases] }))
      let count = 0
      for (const p of parsed) {
        let cat = cats.find((c) => c.name === p.category)
        if (!cat) cats.push((cat = { id: uid(), name: p.category, phrases: [] }))
        if (cat.phrases.some((x) => x.text === p.text && (x.title || '') === p.title)) continue // already there
        cat.phrases.push({ id: uid(), text: p.text, title: p.title, color: p.color, image: '' })
        count++
      }
      store.update({ categories: cats })
      broadcast('data:changed', store.get())
      return { ok: true, count }
    } catch (err) {
      return { error: err.message }
    }
  })

  ipcMain.on('clip:write', (e, text) => clipboard.writeText(String(text)))

  ipcMain.handle('export:category', async (e, id) => {
    const cat = store.get().categories.find((c) => c.id === id)
    if (!cat) return { error: 'Category not found' }
    const r = await dialog.showSaveDialog(dock, {
      defaultPath: `${cat.name.replace(/[\\/:*?"<>|]/g, '_')}.xlsx`,
      filters: [{ name: 'Excel', extensions: ['xlsx'] }],
    })
    if (r.canceled) return { canceled: true }
    return { ok: true, count: writeSheet(r.filePath, [cat]) }
  })

  ipcMain.handle('export:phrase', async (e, p) => {
    const name = (p.title || p.text.slice(0, 24) || 'phrase').replace(/[\\/:*?"<>|\r\n]/g, '_')
    const r = await dialog.showSaveDialog(dock, { defaultPath: name + '.txt', filters: [{ name: 'Text', extensions: ['txt'] }] })
    if (r.canceled) return { canceled: true }
    fs.writeFileSync(r.filePath, p.text)
    return { ok: true }
  })

  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    dataFile: store.file,
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    platform: process.platform + ' ' + process.arch,
  }))
  // only our own pages can be opened from the app
  const LINKS = ['https://phrasedock.vercel.app', 'https://github.com/leonillus7cub/PhraseDock']
  ipcMain.on('app:open', (e, url) => {
    if (typeof url === 'string' && LINKS.some((l) => url === l || url.startsWith(l + '/'))) shell.openExternal(url)
  })
  ipcMain.handle('update:check', async () => {
    try { return await updater.check() } catch (err) { return { error: err.message } }
  })
  ipcMain.handle('update:install', async (e, info) => {
    try {
      return await updater.install(info, (p) => e.sender.send('update:progress', p))
    } catch (err) {
      return { error: err.message }
    }
  })
  ipcMain.on('app:showData', () => shell.showItemInFolder(store.file))
}

// ---------- boot ----------
app.whenReady().then(() => {
  store = new Store(path.join(app.getPath('userData'), 'phrasedock.json'))
  helper = new Helper(path.join(app.getPath('userData'), 'helper'))
  helper.start()
  registerIpc()
  createDock()
  createHandle()
  createTray()
  applySettingsSideEffects()
  setInterval(tick, 400)
})

app.on('second-instance', showDock)
app.on('will-quit', () => {
  globalShortcut.unregisterAll()
  store?.flush()
  helper?.stop()
})
app.on('window-all-closed', () => {
  // keep running in the tray only if the dock is merely hidden; closing everything quits
  app.quit()
})
