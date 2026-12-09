<script setup>
import { ref, computed, watch, nextTick, onMounted } from 'vue'
import { state, saveCategories, saveSettings, uid } from '../state'
import { t } from '../i18n'
import { thumb } from '../images'
import { COLORS } from '../colors'
import Modal from '../components/Modal.vue'
import { playSound } from '../sound'

const api = window.api
const activeId = ref(null)
const query = ref('')
const searchOpen = ref(false)
const searchEl = ref(null)
const modal = ref(null) // { kind, title, value, onSave }
const flashId = ref(null)
const toast = ref('')
const pinned = ref(true)
const sortMode = ref(false) // "Drag to Sort": rows can only be dragged while this is on
const phraseClip = ref(null) // internal clipboard for Copy / Cut / Paste Phrase: { phrase, cut }
let dragFrom = -1
let toastTimer = null

const s = computed(() => state.settings)
const active = computed(() => state.categories.find((c) => c.id === activeId.value) || state.categories[0])

// keep a valid selection, and tell the main process which category F1-F10 should use
watch(
  () => [state.categories, activeId.value],
  () => {
    if (!state.categories.some((c) => c.id === activeId.value)) activeId.value = state.categories[0]?.id ?? null
    api.setActiveCategory(activeId.value)
  },
  { immediate: true, deep: true }
)

// ---- what the list shows: the active category, or search hits across all categories
const rows = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return (active.value?.phrases ?? []).map((p, i) => ({ ...p, n: i + 1, cat: active.value }))
  return state.categories.flatMap((c) =>
    c.phrases
      .filter((p) => (p.text + ' ' + (p.title || '')).toLowerCase().includes(q))
      .map((p, i) => ({ ...p, n: i + 1, cat: c }))
  )
})
const searching = computed(() => query.value.trim() !== '')

function flashToast(msg, ms = 1600) {
  toast.value = msg
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = ''), ms)
}

// ---- resizable layout: drag the line under the category tabs, and drag the panel's outer edge
const navEl = ref(null)
const navH = ref(Number(state.settings.categoryAreaHeight) || 0)
watch(() => state.settings.categoryAreaHeight, (v) => (navH.value = Number(v) || 0))
function startNavDrag(e) {
  e.preventDefault()
  const startY = e.clientY
  const startH = navEl.value.offsetHeight
  const max = Math.round(window.innerHeight * 0.7)
  const move = (ev) => (navH.value = Math.min(max, Math.max(36, Math.round(startH + ev.clientY - startY))))
  const up = () => {
    removeEventListener('pointermove', move)
    removeEventListener('pointerup', up)
    saveSettings({ categoryAreaHeight: navH.value })
  }
  addEventListener('pointermove', move)
  addEventListener('pointerup', up)
}
function resetNav() {
  navH.value = 0
  saveSettings({ categoryAreaHeight: 0 })
}
const gripOnLeft = computed(() => s.value.dockPosition === 'left')
function startWidthDrag(e) {
  e.preventDefault()
  const el = e.currentTarget
  el.setPointerCapture(e.pointerId) // keep receiving move/up even when the cursor outruns the window
  const startX = e.screenX
  const startW = window.innerWidth
  const widthAt = (ev) => startW + (gripOnLeft.value ? startX - ev.screenX : ev.screenX - startX)
  const move = (ev) => api.setDockWidth(widthAt(ev))
  const up = (ev) => {
    el.removeEventListener('pointermove', move)
    el.removeEventListener('pointerup', up)
    el.removeEventListener('pointercancel', up)
    api.setDockWidth(widthAt(ev), true)
  }
  el.addEventListener('pointermove', move)
  el.addEventListener('pointerup', up)
  el.addEventListener('pointercancel', up)
}

// ---- sending: the front button ALWAYS sends; clicking the row follows the Settings choice
function send(row) {
  playSound('send', s.value.soundEnabled)
  api.send(row.text, row.image).then((r) => r?.error && flashToast(r.error, 2600))
  flashId.value = row.id
  setTimeout(() => (flashId.value = null), 450)
}
const onClick = (row) => !s.value.doubleClickSend && !sortMode.value && send(row)
const onDblClick = (row) => s.value.doubleClickSend && !sortMode.value && send(row)

api.onPreview((text) => flashToast(text))

// ---- pin
const togglePin = () => (pinned.value = api.togglePin())

// ---- search
async function toggleSearch() {
  searchOpen.value = !searchOpen.value
  if (!searchOpen.value) {
    query.value = ''
    api.setFocusable(false) // the input is removed, so its focusout never fires
  } else focusSearch()
}
async function focusSearch() {
  api.setFocusable(true)
  await nextTick()
  setTimeout(() => searchEl.value?.focus(), 60)
}
function onKeydown(e) {
  if (e.key === 'Tab' && s.value.tabToSearch) {
    e.preventDefault()
    searchOpen.value = true
    focusSearch()
  } else if (e.key === 'Escape') {
    if (sortMode.value) return (sortMode.value = false)
    if (query.value || searchOpen.value) {
      query.value = ''
      searchOpen.value = false
      searchEl.value?.blur()
      api.setFocusable(false)
    }
  }
}
onMounted(() => addEventListener('keydown', onKeydown))

// ---- helpers on a right-click target: { type: 'phrase'|'category', cat, id? }
const phraseOf = (target) => target.cat.phrases.find((p) => p.id === target.id)

// ---- context menus. Each area only offers its own actions:
//   category tabs / empty tab area -> category actions     phrase rows / empty list area -> phrase actions
function openMenu(e, target) {
  e.preventDefault()
  const isPhrase = target?.type === 'phrase'
  const isCat = target?.type === 'category'
  const inCategoryArea = isCat || target?.type === 'category-area'
  const items = []

  if (inCategoryArea) {
    items.push({ label: t('addCategory'), action: addCategory })
    if (isCat) {
      items.push({ label: t('editCategory'), action: () => editTarget(target) })
      items.push({ label: t('export'), children: [{ label: t('exportCategory'), action: () => api.exportCategory(target.cat.id).then(reportExport) }] })
      items.push({ label: t('deleteCategory'), danger: true, action: () => deleteTarget(target) })
    }
    return showNativeMenu(items)
  }

  // phrase area (a phrase row, or the empty space under the list)
  if (isPhrase)
    items.push({ label: t('copyContent'), action: () => (api.copyText(phraseOf(target).text), flashToast(t('copied'), 900)) })
  items.push({ label: t('addPhrase'), action: addPhrase })
  if (isPhrase) {
    items.push({ label: t('editPhrase2'), action: () => editTarget(target) })
    items.push({ label: t('copy'), action: () => (phraseClip.value = { phrase: { ...phraseOf(target) }, cut: false, from: target.cat.id }) })
    items.push({ label: t('cut'), action: () => (phraseClip.value = { phrase: { ...phraseOf(target) }, cut: true, from: target.cat.id }) })
  }
  if (phraseClip.value) items.push({ label: t('paste'), action: pastePhrase })
  if (isPhrase) {
    const cur = phraseOf(target).color || ''
    items.push({
      label: t('setColor'),
      children: [
        { label: t('noColor'), color: '', checked: !cur, action: () => setColor(target, '') },
        ...COLORS.map((c) => ({ label: c.name, color: c.hex, checked: cur === c.hex, action: () => setColor(target, c.hex) })),
      ],
    })
  }
  items.push({ label: t('dragSort'), checked: sortMode.value, action: () => (sortMode.value = !sortMode.value) })
  if (isPhrase) {
    items.push({ label: t('export'), children: [{ label: t('exportPhrase'), action: () => api.exportPhrase({ title: phraseOf(target).title, text: phraseOf(target).text }).then(reportExport) }] })
    items.push({ label: t('deletePhrase'), danger: true, action: () => deleteTarget(target) })
  }
  showNativeMenu(items)
}

// Menu items hold functions, which can't cross to the main process, so send plain data with an id
// per item and run the matching action when the main process says which one was picked.
async function showNativeMenu(items) {
  const actions = {}
  let n = 0
  const strip = (list) =>
    list.map((it) => {
      const o = { label: it.label, disabled: it.disabled, checked: it.checked }
      if ('color' in it) o.color = it.color
      if (it.children) o.children = strip(it.children)
      else {
        o.id = String(++n)
        actions[o.id] = it.action
      }
      return o
    })
  const id = await api.showMenu(strip(items))
  if (id) actions[id]?.()
}

function reportExport(r) {
  if (r?.ok) flashToast(t('exported'), 1200)
  else if (r?.error) flashToast(`${t('failed')}: ${r.error}`)
}

// ---- phrase actions
function addPhrase() {
  const cat = active.value
  if (!cat) return addCategory()
  modal.value = {
    kind: 'phrase',
    title: t('newPhrase'),
    value: { title: '', text: '', color: '', image: '' },
    onSave: (p) => {
      cat.phrases.push({ id: uid(), ...p })
      saveCategories()
    },
  }
}
function addCategory() {
  modal.value = {
    kind: 'category',
    title: t('newCategory'),
    value: '',
    onSave: (name) => {
      const c = { id: uid(), name, phrases: [] }
      state.categories.push(c)
      activeId.value = c.id
      saveCategories()
    },
  }
}
function editTarget(target) {
  if (target.type === 'category') {
    modal.value = {
      kind: 'category',
      title: t('renameCategory'),
      value: target.cat.name,
      onSave: (name) => {
        target.cat.name = name
        saveCategories()
      },
    }
  } else {
    const p = phraseOf(target)
    modal.value = {
      kind: 'phrase',
      title: t('editPhrase'),
      value: { title: p.title || '', text: p.text, color: p.color || '', image: p.image || '' },
      onSave: (v) => {
        Object.assign(p, v)
        saveCategories()
      },
    }
  }
}
function deleteTarget(target) {
  modal.value = {
    kind: 'confirm',
    title: target.type === 'category' ? t('deleteCategory') : t('deletePhrase'),
    onSave: () => {
      if (target.type === 'category') state.categories = state.categories.filter((c) => c.id !== target.cat.id)
      else target.cat.phrases = target.cat.phrases.filter((p) => p.id !== target.id)
      saveCategories()
    },
  }
}
function setColor(target, hex) {
  phraseOf(target).color = hex
  saveCategories()
}
function pastePhrase() {
  const clip = phraseClip.value
  const cat = active.value
  if (!clip || !cat) return
  if (clip.cut) {
    const src = state.categories.find((c) => c.id === clip.from)
    if (src) src.phrases = src.phrases.filter((p) => p.id !== clip.phrase.id)
    phraseClip.value = null // a cut can only be pasted once
  }
  cat.phrases.push({ ...clip.phrase, id: uid() })
  saveCategories()
}
function saveModal(val) {
  modal.value.onSave(val)
  modal.value = null
}

// ---- drag to reorder (only while "Drag to Sort" is on, never in search results)
function onDrop(i) {
  const list = active.value.phrases
  if (dragFrom < 0 || dragFrom === i) return
  list.splice(i, 0, list.splice(dragFrom, 1)[0])
  dragFrom = -1
  saveCategories()
}
const pad = (n) => String(n).padStart(2, '0')
const rowStyle = (row) => ({
  fontSize: s.value.listFontSize + 'px',
  borderLeft: `3px solid ${row.color || 'transparent'}`,
  background: row.color ? `color-mix(in srgb, ${row.color} 16%, transparent)` : '',
})
</script>

<template>
  <div class="relative flex h-full flex-col" @contextmenu.prevent>
    <!-- drag the outer edge to change the panel width -->
    <div
      class="absolute inset-y-0 z-30 w-1.5 cursor-ew-resize hover:bg-accent/40"
      :class="gripOnLeft ? 'left-0' : 'right-0'"
      @pointerdown="startWidthDrag"
    />
    <!-- title bar -->
    <header class="drag flex h-8 shrink-0 items-center justify-between border-b border-line bg-panel pl-3">
      <span class="text-xs font-semibold tracking-wide">PhraseDock</span>
      <div class="no-drag flex h-full">
        <button
          class="grid w-10 place-items-center hover:bg-panel2"
          :class="pinned ? 'text-accent' : 'text-muted'"
          :title="t('pin')"
          @click="togglePin"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <path d="M5 3h14M12 21V8m0 0-5 5m5-5 5 5" />
          </svg>
        </button>
        <button
          v-if="s.dockPosition !== 'off'"
          class="grid w-10 place-items-center text-muted hover:bg-panel2 hover:text-ink"
          title="Collapse"
          @click="api.closeDock()"
        >
          {{ s.dockPosition === 'left' ? '»' : '«' }}
        </button>
        <button class="grid w-10 place-items-center text-muted hover:bg-panel2" :title="t('minimize')" @click="api.minimize()">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14" /></svg>
        </button>
      </div>
    </header>

    <!-- categories -->
    <nav
      ref="navEl"
      class="shrink-0 gap-1.5 overflow-y-auto p-2"
      :style="{ fontSize: s.categoryFontSize + 'px', ...(navH ? { height: navH + 'px' } : {}) }"
      :class="s.categoryGrid ? 'grid grid-cols-3' : 'flex flex-wrap'"
      @contextmenu="openMenu($event, { type: 'category-area' })"
    >
      <button
        v-for="c in state.categories"
        :key="c.id"
        class="truncate rounded-md border px-2.5 py-1.5 text-center transition-colors"
        :class="
          c.id === active?.id && !searching
            ? 'border-accent bg-accent/20 text-ink'
            : 'border-line bg-panel text-muted hover:bg-panel2 hover:text-ink'
        "
        :title="c.name"
        @click="(activeId = c.id), (query = ''), playSound('tab', s.value.soundEnabled)"
        @contextmenu.stop="(activeId = c.id), openMenu($event, { type: 'category', cat: c })"
      >
        {{ c.name }}
      </button>
    </nav>
    <!-- drag this line up / down to make the category area taller or shorter (double-click = fit) -->
    <div
      class="group relative z-10 h-2 shrink-0 cursor-ns-resize border-b border-line bg-transparent hover:bg-accent/30"
      :title="t('dragToResize')"
      @pointerdown="startNavDrag"
      @dblclick="resetNav"
    >
      <span class="absolute top-1/2 left-1/2 h-0.5 w-8 -translate-x-1/2 -translate-y-1/2 rounded bg-line group-hover:bg-accent" />
    </div>

    <!-- search (top, only when opened and not docked to the bottom) -->
    <div v-if="searchOpen && !s.bottomSearch" class="shrink-0 border-b border-line p-2">
      <input
        ref="searchEl"
        v-model="query"
        :placeholder="t('search')"
        class="w-full rounded-md border border-line bg-panel px-2.5 py-1.5 text-[13px] outline-none focus:border-accent"
      />
    </div>

    <div v-if="sortMode" class="flex shrink-0 items-center justify-between gap-2 bg-accent/20 py-1 pr-1.5 pl-3 text-xs text-accent">
      <span>{{ t('sortHint') }}</span>
      <button class="rounded bg-accent px-2.5 py-0.5 font-medium text-white hover:brightness-110" @click="sortMode = false">{{ t('done') }}</button>
    </div>

    <!-- phrase list -->
    <main class="min-h-0 flex-1 overflow-y-auto" @contextmenu="openMenu($event, { type: 'phrase-area' })">
      <ul v-if="rows.length">
        <li
          v-for="(row, i) in rows"
          :key="row.id"
          class="flex items-center gap-2 border-b border-line/60 py-1.5 pr-3 pl-1.5 leading-snug hover:bg-panel2"
          :class="[{ flash: flashId === row.id }, sortMode ? 'cursor-grab' : 'cursor-pointer']"
          :style="rowStyle(row)"
          :title="row.text"
          :draggable="sortMode && !searching"
          @click="onClick(row)"
          @dblclick="onDblClick(row)"
          @contextmenu.stop="openMenu($event, { type: 'phrase', id: row.id, cat: row.cat })"
          @dragstart="dragFrom = i"
          @dragover.prevent
          @drop.prevent="onDrop(i)"
        >
          <!-- front button: always sends straight into the app you were using -->
          <button
            class="grid size-6 shrink-0 place-items-center rounded-md bg-accent/15 text-accent transition-colors hover:bg-accent hover:text-white active:scale-95"
            :title="t('sendNow')"
            @click.stop="send(row)"
            @dblclick.stop
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">
              <path d="M22 2 11 13M22 2l-7 20-4-9-9-4 20-7z" />
            </svg>
          </button>
          <span
            v-if="s.showNumbers"
            class="shrink-0 tabular-nums text-muted"
            :class="{ 'font-bold text-ink': s.boldNumbers }"
            :style="{ fontSize: s.listFontSize + 'px' }"
          >
            {{ s.hotkeysEnabled && !searching && row.n <= 10 ? 'F' + row.n : pad(row.n) + '.' }}
          </span>
          <span class="min-w-0 flex-1" :class="s.wrapList ? 'break-words whitespace-pre-wrap' : 'truncate'">
            <img v-if="row.image && thumb(row.image)" :src="thumb(row.image)" class="mr-1.5 inline-block h-5 w-5 rounded object-cover align-middle" />
            {{ row.title || row.text || (row.image ? t('imageLabel') : '') }}
            <span v-if="searching" class="ml-1 text-[11px] text-accent">· {{ row.cat.name }}</span>
          </span>
          <span v-if="sortMode" class="text-muted">⠿</span>
        </li>
      </ul>
      <p v-else class="p-6 text-center text-[13px] text-muted">{{ t('emptyCategory') }}</p>
    </main>

    <!-- toast: F-key preview, copied, exported... -->
    <div
      v-if="toast"
      class="pointer-events-none absolute right-2 bottom-11 left-2 z-30 rounded-lg border border-line bg-panel2 p-2 text-[13px] shadow-xl"
    >
      {{ toast }}
    </div>

    <!-- bottom bar -->
    <footer class="flex h-9 shrink-0 items-center gap-2 border-t border-line bg-panel px-2">
      <input
        v-if="s.bottomSearch"
        ref="searchEl"
        v-model="query"
        :placeholder="t('search')"
        class="min-w-0 flex-1 rounded-md border border-line bg-bg px-2.5 py-1 text-[13px] outline-none focus:border-accent"
      />
      <span v-else class="flex-1" />
      <button
        v-if="!s.bottomSearch"
        class="grid size-6 place-items-center rounded text-muted hover:text-ink"
        :class="{ 'text-accent': searchOpen }"
        :title="t('search')"
        @click="toggleSearch"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
      </button>
      <button class="grid size-6 place-items-center rounded text-muted hover:text-ink" :title="t('settings')" @click="api.openSettings()">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5h0a1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
      </button>
    </footer>

    <Modal v-if="modal" :kind="modal.kind" :title="modal.title" :value="modal.value" @save="saveModal" @cancel="modal = null" />
  </div>
</template>
