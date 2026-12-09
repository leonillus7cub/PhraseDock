// A tiny document store: one JSON file, held in memory, written with a debounce.
// (Same idea as MongoDB, just a single document - enough for a few thousand phrases.)
const fs = require('fs')
const path = require('path')
const { randomUUID } = require('crypto')

const DEFAULT_SETTINGS = {
  language: 'en',
  theme: 'dark',
  startOnBoot: false,
  hideOnStartup: false,
  doubleClickSend: false, // false = single click sends
  showNumbers: true,
  boldNumbers: false,
  restoreClipboard: true,
  categoryGrid: false, // 3x3 grid instead of wrapping chips
  hideTaskbarWhenMinimized: false,
  bottomSearch: false,
  tabToSearch: false,
  categoryFontSize: 12,
  listFontSize: 12,
  dockPosition: 'right', // left | off | right
  dockWidth: 340, // panel width in px (drag the edge to change)
  categoryAreaHeight: 0, // px height of the category tabs area, 0 = fit the tabs
  dockApps: [], // [{ name: 'chrome', label: 'Chrome', enabled: true }]
  hotkeysEnabled: false,
  hotkeysGlobal: false,
  hotkeysPreview: false,
  pressEnterAfterSend: false,
  browserChatOnly: false, // docks to a browser only when the tab title looks like a chat / inbox page
  soundEnabled: true, // soft click sound when a phrase is sent
  wrapList: false, // false = one line per phrase with ellipsis
}

// Chat apps people usually want the dock beside. Seeded once; after that the user owns the list.
// name = process name without .exe (lower-case). '*' = universal attach (any app in front).
const DEFAULT_APPS = [
  { name: 'telegram', label: 'Telegram', enabled: true },
  { name: 'whatsapp', label: 'WhatsApp', enabled: true },
  { name: 'whatsapp.root', label: 'WhatsApp (Store)', enabled: true },
  { name: 'weixin', label: '微信新版 (WeChat 4)', enabled: true },
  { name: 'wechat', label: '微信 (WeChat)', enabled: true },
  { name: 'wxwork', label: '企业微信 (WeCom)', enabled: true },
  { name: 'qq', label: 'QQ / QQ-NT', enabled: true },
  { name: 'aliworkbench', label: '千牛 (Qianniu)', enabled: true },
  { name: 'aliim', label: '阿里旺旺 (AliWangWang)', enabled: true },
  { name: 'dingtalk', label: '钉钉 (DingTalk)', enabled: true },
  { name: 'feishu', label: '飞书 (Feishu)', enabled: true },
  { name: 'lark', label: 'Lark', enabled: true },
  // browsers: for Facebook Page inbox / Messenger / WhatsApp Web / Telegram Web and any other web chat
  { name: 'chrome', label: 'Chrome (browser)', enabled: true },
  { name: 'msedge', label: 'Edge (browser)', enabled: true },
  { name: 'firefox', label: 'Firefox (browser)', enabled: true },
  { name: 'brave', label: 'Brave (browser)', enabled: true },
  { name: 'opera', label: 'Opera / Opera GX (browser)', enabled: true },
  { name: 'vivaldi', label: 'Vivaldi (browser)', enabled: true },
  { name: 'chromium', label: 'Chromium (browser)', enabled: true },
  { name: 'bitbrowser', label: 'BitBrowser', enabled: true },
  { name: '*', label: '通用吸附 (Any app)', enabled: false },
]
const BROWSERS = ['chrome', 'msedge', 'firefox', 'brave', 'opera', 'vivaldi', 'chromium', 'bitbrowser']
const CATALOG_VERSION = 3 // bump when DEFAULT_APPS gains entries: missing ones are added (never touching existing choices)

const uid = () => randomUUID()
const ph = (text) => ({ id: uid(), text })

function seedCategories() {
  return [
    {
      id: uid(),
      name: 'Welcome',
      phrases: [
        ph('Hello! Thanks for reaching out. How can I help you today?'),
        ph('Please give me a moment while I check that for you.'),
        ph('Right-click this list to add, edit or delete phrases. Today is {date}.'),
      ],
    },
    {
      id: uid(),
      name: 'Follow up',
      phrases: [ph('Just following up on my last message - any update?'), ph('Thank you for your patience!')],
    },
  ]
}

class Store {
  constructor(file) {
    this.file = file
    this.timer = null
    this.state = { settings: { ...DEFAULT_SETTINGS }, categories: seedCategories() }
    this.load()
    const st = this.state.settings
    if (!st.dockAppsSeeded) {
      if (!st.dockApps.length) st.dockApps = DEFAULT_APPS.map((a) => ({ ...a }))
      st.dockAppsSeeded = true
      st.catalogVersion = CATALOG_VERSION
      this.schedule()
    } else if ((st.catalogVersion || 1) < CATALOG_VERSION) {
      for (const a of DEFAULT_APPS) if (!st.dockApps.some((x) => x.name === a.name)) st.dockApps.push({ ...a })
      // version 3 turns the browsers on once (they were listed but off); after that the user's choice always wins
      if ((st.catalogVersion || 1) < 3) for (const a of st.dockApps) if (BROWSERS.includes(a.name)) a.enabled = true
      st.catalogVersion = CATALOG_VERSION
      this.schedule()
    }
  }

  load() {
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'))
      this.state.settings = { ...DEFAULT_SETTINGS, ...(raw.settings || {}) }
      if (Array.isArray(raw.categories)) this.state.categories = raw.categories
    } catch {
      this.flush() // first run: write the seed data
    }
  }

  get settings() {
    return this.state.settings
  }

  get() {
    return this.state
  }

  update(partial) {
    if (partial.settings) this.state.settings = { ...this.state.settings, ...partial.settings }
    if (partial.categories) this.state.categories = partial.categories
    this.schedule()
    return this.state
  }

  schedule() {
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.flush(), 300)
  }

  flush() {
    clearTimeout(this.timer)
    fs.mkdirSync(path.dirname(this.file), { recursive: true })
    // write to a temp file then rename, so a crash never leaves half a file
    const tmp = this.file + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2))
    fs.renameSync(tmp, this.file)
  }
}

module.exports = { Store, DEFAULT_SETTINGS, uid }
