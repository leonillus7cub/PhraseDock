// The only bridge between the web page and Node. The page can call these and nothing else.
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('api', {
  getData: () => ipcRenderer.invoke('data:get'),
  update: (partial) => ipcRenderer.invoke('data:update', partial),
  onData: (cb) => ipcRenderer.on('data:changed', (_e, d) => cb(d)),
  onPreview: (cb) => ipcRenderer.on('preview', (_e, t) => cb(t)),

  send: (text, image) => ipcRenderer.invoke('phrase:send', text, image),
  setActiveCategory: (id) => ipcRenderer.send('state:activeCategory', id),

  toggleDock: () => ipcRenderer.send('dock:toggle'),
  closeDock: () => ipcRenderer.send('dock:close'),
  handleSide: () => ipcRenderer.invoke('handle:side'),
  onHandleSide: (cb) => ipcRenderer.on('handle:side', (_e, d) => cb(d)),
  minimize: () => ipcRenderer.send('win:minimize'),
  openSettings: () => ipcRenderer.send('win:openSettings'),
  togglePin: () => ipcRenderer.sendSync('win:togglePin'),
  setFocusable: (on) => ipcRenderer.send('win:focusable', on),

  wipeData: () => ipcRenderer.invoke('data:wipe'),
  setDockWidth: (w, save) => ipcRenderer.send('dock:setWidth', w, !!save),
  pickImage: () => ipcRenderer.invoke('image:pick'),
  imageFromClipboard: () => ipcRenderer.invoke('image:fromClipboard'),
  imageThumb: (name) => ipcRenderer.invoke('image:thumb', name),
  showMenu: (items) => ipcRenderer.invoke('menu:show', items),
  copyText: (text) => ipcRenderer.send('clip:write', text),
  exportCategory: (id) => ipcRenderer.invoke('export:category', id),
  exportPhrase: (p) => ipcRenderer.invoke('export:phrase', p),
  runningApps: () => ipcRenderer.invoke('apps:running'),
  exportJson: () => ipcRenderer.invoke('backup:exportJson'),
  importJson: () => ipcRenderer.invoke('backup:importJson'),
  exportExcel: () => ipcRenderer.invoke('backup:exportExcel'),
  importExcel: () => ipcRenderer.invoke('backup:importExcel'),
  info: () => ipcRenderer.invoke('app:info'),
  checkUpdate: () => ipcRenderer.invoke('update:check'),
  installUpdate: (info) => ipcRenderer.invoke('update:install', info),
  onUpdateProgress: (cb) => {
    const h = (e, p) => cb(p)
    ipcRenderer.on('update:progress', h)
    return () => ipcRenderer.removeListener('update:progress', h)
  },
  openLink: (url) => ipcRenderer.send('app:open', url),
  showDataFile: () => ipcRenderer.send('app:showData'),
})
