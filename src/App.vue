<script setup>
import { onMounted, watchEffect, computed, ref } from 'vue'
import { state, init } from './state'
import Dock from './views/Dock.vue'
import Settings from './views/Settings.vue'
import Handle from './views/Handle.vue'

// Two windows, one page: the hash picks which view to render.
const route = location.hash.replace('#/', '') || 'dock'
const view = computed(() => ({ settings: Settings, handle: Handle })[route] || Dock)

onMounted(init)

const KNOWN = ['dark', 'light', 'midnight', 'nord', 'forest', 'rose', 'sepia']
const media = window.matchMedia('(prefers-color-scheme: dark)')
const systemDark = ref(media.matches)
media.addEventListener('change', (e) => (systemDark.value = e.matches))
watchEffect(() => {
  const th = state.settings.theme
  document.documentElement.dataset.theme = th === 'system' ? (systemDark.value ? 'dark' : 'light') : KNOWN.includes(th) ? th : 'dark'
})

// The dock window is non-focusable so it never steals focus from the app you're typing in.
// It becomes focusable only while one of our own text fields is in use.
if (route === 'dock') {
  const isField = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')
  document.addEventListener('pointerdown', (e) => isField(e.target) && window.api.setFocusable(true), true)
  document.addEventListener('focusin', (e) => isField(e.target) && window.api.setFocusable(true))
  // Only give the keyboard back to the chat app once focus has really left every field. Moving between fields
  // (or clicking a button inside the editor) fires focusout too, and handing focus away then would fight the editor.
  let releaseTimer
  document.addEventListener('focusout', (e) => {
    if (!isField(e.target)) return
    clearTimeout(releaseTimer)
    releaseTimer = setTimeout(() => {
      if (isField(document.activeElement) || document.querySelector('[data-modal]')) return
      window.api.setFocusable(false)
    }, 150)
  })
}
</script>

<template>
  <component :is="view" v-if="state.ready" />
</template>
