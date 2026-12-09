<script setup>
// Full emoji picker: groups, search and "recently used". Data comes from the emojibase-data package
// and is loaded the first time the picker opens, so it costs nothing at startup.
import { ref, computed, onMounted } from 'vue'
import { t } from '../i18n'

const emit = defineEmits(['pick'])
const data = ref(null)
const query = ref('')
const group = ref('recent')
const RECENT_KEY = 'phrasedock.recentEmoji'
const recent = ref([])
try {
  recent.value = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]')
} catch {}
if (!recent.value.length) group.value = 0

const GROUPS = [
  { id: 'recent', icon: '🕘', name: 'recentEmoji' },
  { id: 0, icon: '😀', name: 'smileys' },
  { id: 1, icon: '👋', name: 'people' },
  { id: 3, icon: '🐶', name: 'animals' },
  { id: 4, icon: '🍔', name: 'food' },
  { id: 5, icon: '🚗', name: 'travel' },
  { id: 6, icon: '⚽', name: 'activities' },
  { id: 7, icon: '💡', name: 'objects' },
  { id: 8, icon: '❤️', name: 'symbols' },
  { id: 9, icon: '🏁', name: 'flags' },
]

onMounted(async () => {
  const mod = await import('emojibase-data/en/compact.json')
  data.value = (mod.default || mod).filter((e) => e.group !== undefined && e.group !== 2)
})

const list = computed(() => {
  if (!data.value) return []
  const q = query.value.trim().toLowerCase()
  if (q) {
    const words = q.replace(/-/g, ' ').split(/s+/).filter(Boolean)
    return data.value
      .filter((e) => {
        const hay = (e.label + ' ' + (e.tags || []).join(' ')).replace(/-/g, ' ')
        return words.every((w) => hay.includes(w))
      })
      .slice(0, 160)
      .map((e) => e.unicode)
  }
  if (group.value === 'recent') return recent.value
  return data.value.filter((e) => e.group === group.value).map((e) => e.unicode)
})

function choose(e) {
  recent.value = [e, ...recent.value.filter((x) => x !== e)].slice(0, 24)
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(recent.value))
  } catch {}
  emit('pick', e)
}
</script>

<template>
  <div class="rounded-lg border border-line bg-panel2 p-1.5" @pointerdown.stop>
    <input
      v-model="query"
      :placeholder="t('searchEmoji')"
      class="mb-1.5 w-full rounded-md border border-line bg-bg px-2 py-1 text-xs outline-none focus:border-accent"
    />
    <div v-if="!query" class="mb-1 flex gap-0.5 border-b border-line pb-1">
      <button
        v-for="g in GROUPS"
        :key="g.id"
        class="flex-1 rounded py-0.5 text-sm hover:bg-accent/20"
        :class="group === g.id ? 'bg-accent/30' : ''"
        @click="group = g.id"
      >
        {{ g.icon }}
      </button>
    </div>
    <div class="grid max-h-44 grid-cols-9 gap-0.5 overflow-y-auto text-xl">
      <button v-for="e in list" :key="e" class="rounded p-0.5 leading-none hover:bg-accent/30" @click="choose(e)">{{ e }}</button>
      <p v-if="data && !list.length" class="col-span-9 py-3 text-center text-xs text-muted">{{ group === 'recent' && !query ? t('noRecent') : t('noResults') }}</p>
      <p v-if="!data" class="col-span-9 py-3 text-center text-xs text-muted">…</p>
    </div>
  </div>
</template>
