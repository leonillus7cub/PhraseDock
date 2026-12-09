<script setup>
import { ref, computed, reactive } from 'vue'
import { state, saveSettings } from '../state'
import { t } from '../i18n'
import Check from '../components/Check.vue'
import iconUrl from '../assets/icon.png'
import { playSound } from '../sound'
import Icon from '../components/Icon.vue'
import { LANGUAGES } from '../locales'
import { THEMES } from '../themes'

const api = window.api
const tab = ref('basic')
const s = computed(() => state.settings)
const tabs = [
  { id: 'basic', icon: 'M12 2 2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5' },
  { id: 'dock', icon: 'M3 4h18v16H3zM15 4v16M18 9h.01M18 13h.01' },
  { id: 'backup', icon: 'M12 3v12M7.5 10.5 12 15l4.5-4.5M4 17v3h16v-3' },
  { id: 'hotkey', icon: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M8 14h8' },
  { id: 'about', icon: 'M12 8h.01M11 12h1v5h1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z' },
]
const THEME_NAMES = {
  system: 'themeSystem', dark: 'dark', light: 'light', midnight: 'themeMidnight', nord: 'themeNord', forest: 'themeForest', rose: 'themeRose', sepia: 'themeSepia',
}
const themeName = (id) => t(THEME_NAMES[id])
const set = (key, v) => saveSettings({ [key]: v })
const num = (key, e) => {
  const n = Math.min(40, Math.max(8, parseInt(e.target.value) || 12))
  saveSettings({ [key]: n })
}

// ---------- Danger zone ----------
const wipeOpen = ref(false)
const wipeWord = ref('')
const wipeMsg = ref('')
async function wipeAll() {
  if (wipeWord.value.trim() !== t('wipeWord')) return
  await api.wipeData()
  wipeOpen.value = false
  wipeWord.value = ''
  wipeMsg.value = t('wipeDone')
}

// ---------- Dock tab ----------
const appQuery = ref('')
const manual = ref('')
const running = ref(null) // null = picker closed
const apps = computed(() => (s.value.dockApps ?? []).filter((a) => a.label.toLowerCase().includes(appQuery.value.toLowerCase())))
const setApps = (list) => saveSettings({ dockApps: list })
const toggleApp = (a) => setApps(s.value.dockApps.map((x) => (x.name === a.name ? { ...x, enabled: !x.enabled } : x)))
const removeApp = (a) => setApps(s.value.dockApps.filter((x) => x.name !== a.name))
const allApps = (fn) => setApps(s.value.dockApps.map((x) => ({ ...x, enabled: fn(x) })))
function addApp(name, label) {
  name = name.trim().toLowerCase().replace(/\.exe$/, '')
  if (!name || s.value.dockApps.some((x) => x.name === name)) return
  setApps([...s.value.dockApps, { name, label: label || name, enabled: true }])
  manual.value = ''
}
async function loadRunning() {
  running.value = running.value ? null : await api.runningApps()
}

// ---------- Backup tab ----------
const status = ref('')
async function run(fn, doneWord) {
  status.value = '…'
  const r = await fn()
  if (r.canceled) status.value = ''
  else if (r.error) status.value = `${t('failed')}: ${r.error}`
  else status.value = `${t(doneWord)} ${r.count ?? ''} ${r.count != null ? t('items') : ''}`.trim()
}

// ---------- Updates ----------
const upd = reactive({ phase: '', info: null, percent: 0, error: '', busy: false })
async function checkUpdate() {
  Object.assign(upd, { phase: 'checking', error: '' })
  const r = await api.checkUpdate()
  if (r.error) return Object.assign(upd, { phase: 'error', error: t('updFailed') + ' ' + r.error })
  if (r.available) Object.assign(upd, { phase: 'available', info: r })
  else upd.phase = 'uptodate'
}
async function installUpdate() {
  upd.busy = true
  Object.assign(upd, { phase: 'downloading', percent: 0 })
  const off = api.onUpdateProgress((p) => Object.assign(upd, { phase: p.phase, percent: p.percent }))
  const r = await api.installUpdate(JSON.parse(JSON.stringify(upd.info)))
  off()
  if (r?.error) Object.assign(upd, { phase: 'error', error: t('updFailed') + ' ' + r.error, busy: false })
}

const info = ref({ version: '', dataFile: '', electron: '', chrome: '', node: '', platform: '' })
api.info().then((i) => (info.value = i))

const inputCls =
  'rounded-lg border border-line bg-panel px-3 py-2 text-[13px] outline-none focus:border-accent'
const btnCls = 'inline-flex items-center gap-2 rounded-md border border-line bg-panel2 px-4 py-2 text-[13px] hover:border-accent'
</script>

<template>
  <div class="flex h-full flex-col">
    <header class="drag h-8 shrink-0 bg-panel" />
    <div class="flex min-h-0 flex-1">
      <!-- sidebar -->
      <aside class="w-40 shrink-0 space-y-1 border-r border-line bg-panel p-2 pt-3">
        <button
          v-for="x in tabs"
          :key="x.id"
          class="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors"
          :class="tab === x.id ? 'bg-accent text-white' : 'text-ink/85 hover:bg-panel2'"
          @click="tab = x.id"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path :d="x.icon" /></svg>
          {{ t(x.id) }}
        </button>
      </aside>

      <!-- content -->
      <main class="min-w-0 flex-1 space-y-3 overflow-y-auto p-4">
        <!-- BASIC -->
        <template v-if="tab === 'basic'">
          <div class="flex items-center justify-between rounded-lg border border-line bg-panel p-3 text-[13px]">
            {{ t('language') }}
            <select :class="inputCls" class="w-56" :value="s.language" @change="saveSettings({ language: $event.target.value })">
              <option v-for="l in LANGUAGES" :key="l.id" :value="l.id">{{ l.name }}</option>
            </select>
          </div>
          <div class="flex items-center justify-between rounded-lg border border-line bg-panel p-3 text-[13px]">
            {{ t('theme') }}
            <select :class="inputCls" class="w-56" :value="s.theme" @change="saveSettings({ theme: $event.target.value })">
              <option v-for="x in THEMES" :key="x.id" :value="x.id">{{ themeName(x.id) }}</option>
            </select>
          </div>

          <section class="rounded-lg border border-line bg-panel p-3">
            <h3 class="mb-1 text-[13px] font-medium">{{ t('basicSettings') }}</h3>
            <Check :model-value="s.startOnBoot" :label="t('startOnBoot')" @update:model-value="set('startOnBoot', $event)" />
            <Check :model-value="s.hideOnStartup" :label="t('hideOnStartup')" @update:model-value="set('hideOnStartup', $event)" />
            <Check :model-value="s.doubleClickSend" :label="t('doubleClick')" @update:model-value="set('doubleClickSend', $event)" />
            <Check :model-value="s.showNumbers" :label="t('showNumbers')" @update:model-value="set('showNumbers', $event)" />
            <Check :model-value="s.boldNumbers" :label="t('boldNumbers')" @update:model-value="set('boldNumbers', $event)" />
            <Check :model-value="s.restoreClipboard" :label="t('restoreClipboard')" @update:model-value="set('restoreClipboard', $event)" />
            <Check :model-value="s.soundEnabled" :label="t('soundEffects')" @update:model-value="set('soundEnabled', $event); $event && playSound('send', true)" />
            <Check :model-value="s.pressEnterAfterSend" :label="t('pressEnter')" @update:model-value="set('pressEnterAfterSend', $event)" />
            <Check :model-value="s.wrapList" :label="t('wrapList')" @update:model-value="set('wrapList', $event)" />
            <Check :model-value="s.categoryGrid" :label="t('categoryGrid')" @update:model-value="set('categoryGrid', $event)" />
            <Check :model-value="s.hideTaskbarWhenMinimized" :label="t('hideTaskbar')" @update:model-value="set('hideTaskbarWhenMinimized', $event)" />
          </section>

          <section class="rounded-lg border border-line bg-panel p-3">
            <h3 class="mb-1 text-[13px] font-medium">{{ t('searchDocking') }}</h3>
            <Check :model-value="s.bottomSearch" :label="t('bottomSearch')" @update:model-value="set('bottomSearch', $event)" />
            <Check :model-value="s.tabToSearch" :label="t('tabSearch')" @update:model-value="set('tabToSearch', $event)" />
          </section>

          <section class="rounded-lg border border-line bg-panel p-3 text-[13px]">
            <h3 class="mb-3 font-medium">{{ t('otherSettings') }}</h3>
            <label class="mb-3 flex items-center gap-3">
              <span class="w-48 text-right">{{ t('fontCategory') }}</span>
              <input type="number" min="8" max="40" :class="inputCls" class="w-32" :value="s.categoryFontSize" @change="num('categoryFontSize', $event)" />
            </label>
            <label class="flex items-center gap-3">
              <span class="w-48 text-right">{{ t('fontList') }}</span>
              <input type="number" min="8" max="40" :class="inputCls" class="w-32" :value="s.listFontSize" @change="num('listFontSize', $event)" />
            </label>
          </section>

          <!-- DANGER ZONE -->
          <section class="rounded-lg border border-danger/60 bg-panel p-3 text-[13px]">
            <h3 class="mb-1 font-medium text-danger">⚠ {{ t('dangerZone') }}</h3>
            <div class="flex items-center justify-between gap-3">
              <div>
                <div class="font-medium">{{ t('wipeTitle') }}</div>
                <p class="mt-0.5 text-xs text-muted">{{ t('wipeDesc') }}</p>
              </div>
              <button
                class="shrink-0 rounded-md border border-danger px-3 py-1.5 text-danger hover:bg-danger hover:text-white"
                @click="(wipeOpen = !wipeOpen), (wipeMsg = '')"
              >
                {{ t('wipeButton') }}
              </button>
            </div>
            <div v-if="wipeOpen" class="mt-3 flex items-center gap-2 border-t border-line pt-3">
              <input v-model="wipeWord" :placeholder="t('wipeType')" :class="inputCls" class="flex-1" @keydown.enter="wipeAll" />
              <button
                class="rounded-md bg-danger px-3 py-2 text-white disabled:opacity-40"
                :disabled="wipeWord.trim() !== t('wipeWord')"
                @click="wipeAll"
              >
                {{ t('wipeConfirm') }}
              </button>
            </div>
            <p v-if="wipeMsg" class="mt-2 text-xs text-accent">{{ wipeMsg }}</p>
          </section>
        </template>

        <!-- DOCK -->
        <template v-else-if="tab === 'dock'">
          <div class="flex items-center justify-between rounded-lg border border-line bg-panel p-3 text-[13px]">
            {{ t('dockPosition') }}
            <div class="flex gap-5">
              <label v-for="p in ['left', 'off', 'right']" :key="p" class="flex cursor-pointer items-center gap-2">
                <input type="radio" class="accent-accent" :checked="s.dockPosition === p" @change="saveSettings({ dockPosition: p })" />
                {{ t(p) }}
              </label>
            </div>
          </div>
          <p class="px-1 text-xs text-muted">{{ t('dockHint') }}</p>
          <div class="rounded-lg border border-line bg-panel p-3 text-[13px]">
            <Check :model-value="s.browserChatOnly" :label="t('browserChatOnly')" @update:model-value="set('browserChatOnly', $event)" />
            <p class="mt-1 pl-7 text-xs text-muted">{{ t('browserChatHint') }}</p>
          </div>

          <div class="flex flex-wrap items-center gap-2 text-xs">
            <button class="rounded bg-panel2 px-2.5 py-1.5 hover:border-accent" @click="allApps(() => true)">{{ t('selectAll') }}</button>
            <button class="rounded bg-panel2 px-2.5 py-1.5" @click="allApps((x) => !x.enabled)">{{ t('invert') }}</button>
            <button class="rounded bg-panel2 px-2.5 py-1.5" @click="allApps(() => false)">{{ t('deselectAll') }}</button>
            <input v-model="appQuery" :class="inputCls" class="ml-auto w-44 !py-1.5" :placeholder="t('search')" />
          </div>

          <ul class="space-y-1.5">
            <li v-for="a in apps" :key="a.name" class="flex items-center gap-3 rounded-lg border border-line bg-panel px-3 py-2.5 text-[13px]">
              <span class="grid size-8 place-items-center rounded-md bg-panel2 text-xs font-bold uppercase text-muted">{{ a.label.slice(0, 2) }}</span>
              <span class="flex-1 truncate">{{ a.label }}</span>
              <button
                class="relative h-5 w-9 rounded-full transition-colors"
                :class="a.enabled ? 'bg-accent' : 'bg-line'"
                role="switch"
                :aria-checked="a.enabled"
                @click="toggleApp(a)"
              >
                <span class="absolute top-0.5 left-0.5 size-4 rounded-full bg-white transition-transform" :class="a.enabled ? 'translate-x-4' : ''" />
              </button>
              <button class="px-1 text-muted hover:text-danger" title="Remove" @click="removeApp(a)">✕</button>
            </li>
          </ul>
          <p v-if="!s.dockApps?.length" class="p-4 text-center text-xs text-muted">{{ t('noApps') }}</p>
        </template>

        <!-- BACKUP -->
        <template v-else-if="tab === 'backup'">
          <section class="rounded-lg border border-line bg-panel p-4">
            <h3 class="mb-3 text-[13px] font-medium">{{ t('excel') }}</h3>
            <div class="flex gap-3">
              <button :class="btnCls" @click="run(api.importExcel, 'imported')">{{ t('importExcel') }}</button>
              <button :class="btnCls" @click="run(api.exportExcel, 'exported')">{{ t('exportExcel') }}</button>
            </div>
          </section>
          <section class="rounded-lg border border-line bg-panel p-4">
            <h3 class="mb-3 text-[13px] font-medium">{{ t('fullBackup') }}</h3>
            <div class="flex gap-3">
              <button :class="btnCls" @click="run(api.importJson, 'imported')">{{ t('importBackup') }}</button>
              <button :class="btnCls" @click="run(api.exportJson, 'exported')">{{ t('exportBackup') }}</button>
            </div>
          </section>
          <p v-if="status" class="px-1 text-[13px] text-accent">{{ status }}</p>
        </template>

        <!-- HOTKEY -->
        <template v-else-if="tab === 'hotkey'">
          <section class="rounded-lg border border-line bg-panel p-3">
            <h3 class="mb-1 text-[13px] font-medium">{{ t('hotkeysTitle') }}</h3>
            <Check :model-value="s.hotkeysEnabled" :label="t('enableHotkeys')" @update:model-value="set('hotkeysEnabled', $event)" />
            <Check :model-value="s.hotkeysGlobal" :disabled="!s.hotkeysEnabled" :label="t('hotkeysGlobal')" @update:model-value="set('hotkeysGlobal', $event)" />
            <Check :model-value="s.hotkeysPreview" :disabled="!s.hotkeysEnabled" :label="t('hotkeysPreview')" @update:model-value="set('hotkeysPreview', $event)" />
          </section>
          <p class="px-1 text-xs text-muted">{{ t('hotkeysHint') }}</p>
        </template>

        <!-- ABOUT -->
        <template v-else>
          <section class="flex items-center gap-4 rounded-lg border border-line bg-panel p-4">
            <img :src="iconUrl" alt="" class="size-16 rounded-2xl" />
            <div class="min-w-0">
              <h3 class="text-lg font-semibold">PhraseDock</h3>
              <p class="text-[13px] text-muted">{{ t('aboutTagline') }}</p>
              <p class="mt-0.5 text-xs text-muted">{{ t('version') }} {{ info.version }} · {{ t('openSource') }}</p>
            </div>
          </section>

          <section class="flex flex-wrap gap-2 text-[13px]">
            <button :class="btnCls" @click="api.openLink('https://phrasedock.vercel.app')"><Icon name="globe" /> {{ t('aboutWebsite') }}</button>
            <button :class="btnCls" @click="api.openLink('https://github.com/leonillus7cub/PhraseDock')"><Icon name="github" /> {{ t('aboutGithub') }}</button>
            <button :class="btnCls" @click="checkUpdate" :disabled="upd.phase === 'checking' || upd.busy"><Icon name="download" /> {{ t('aboutDownload') }}</button>
            <button :class="btnCls" @click="api.openLink('https://github.com/leonillus7cub/PhraseDock/issues')"><Icon name="flag" /> {{ t('aboutIssue') }}</button>
          </section>

          <!-- update status / progress -->
          <section v-if="upd.phase" class="rounded-lg border border-line bg-panel p-4 text-[13px]">
            <p v-if="upd.phase === 'checking'" class="flex items-center gap-2 text-muted"><span class="spin" />{{ t('updChecking') }}</p>
            <p v-else-if="upd.phase === 'uptodate'" class="text-muted">✓ {{ t('updUpToDate') }} ({{ info.version }})</p>
            <p v-else-if="upd.phase === 'error'" class="text-red-400">{{ upd.error }}</p>
            <template v-else-if="upd.phase === 'available'">
              <p class="font-medium">{{ t('updAvailable') }}: {{ upd.info.latest }} <span class="font-normal text-muted">({{ (upd.info.size / 1048576).toFixed(0) }} MB)</span></p>
              <p class="mt-1 text-xs text-muted">{{ t('updKeep') }}</p>
              <button :class="btnCls" class="mt-3 !border-accent !bg-accent/20" @click="installUpdate"><Icon name="download" /> {{ t('updInstall') }}</button>
            </template>
            <template v-else>
              <p class="mb-2 flex items-center gap-2 font-medium"><span class="spin" />{{ upd.phase === 'downloading' ? t('updDownloading') : upd.phase === 'verifying' ? t('updVerifying') : t('updInstalling') }} <span class="font-normal text-muted">{{ Math.round(upd.percent) }}%</span></p>
              <div class="h-2.5 overflow-hidden rounded-full bg-panel2">
                <div class="bar h-full rounded-full bg-accent" :class="{ indet: upd.phase !== 'downloading' }" :style="{ width: upd.phase === 'downloading' ? upd.percent + '%' : '100%' }" />
              </div>
              <p v-if="upd.phase === 'installing'" class="mt-2 text-xs text-muted">{{ t('updRestart') }}</p>
            </template>
          </section>

          <section class="rounded-lg border border-line bg-panel p-4 text-[13px]">
            <h3 class="mb-2 font-medium">{{ t('aboutTips') }}</h3>
            <ul class="space-y-1.5 text-muted">
              <li v-for="k in ['tip1', 'tip2', 'tip3', 'tip4', 'tip5', 'tip6']" :key="k" class="flex gap-2"><span class="text-accent">•</span>{{ t(k) }}</li>
            </ul>
            <p class="mt-3">{{ t('variables') }}</p>
          </section>

          <section class="rounded-lg border border-line bg-panel p-4 text-[13px]">
            <h3 class="mb-2 font-medium">{{ t('aboutTech') }}</h3>
            <p class="text-muted">Electron {{ info.electron }} · Chromium {{ info.chrome }} · Node {{ info.node }} · {{ info.platform }}</p>
            <p class="mt-1.5 break-all text-muted">{{ t('dataFile') }}: {{ info.dataFile }}</p>
            <button :class="btnCls" class="mt-3" @click="api.showDataFile()"><Icon name="folder" /> {{ t('showDataFile') }}</button>
          </section>
        </template>
      </main>
    </div>
  </div>
</template>
