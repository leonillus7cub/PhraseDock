<script setup>
import { ref, onMounted } from 'vue'

// The tab stuck to the side of the chat app. » when the panel opens to the right, « to the left.
const api = window.api
const side = ref('right')
onMounted(async () => {
  document.documentElement.style.background = 'transparent'
  document.body.style.background = 'transparent'
  side.value = (await window.api.handleSide()).side
  window.api.onHandleSide((d) => (side.value = d.side))
})
</script>

<template>
  <button
    class="grid h-full w-full place-items-center bg-[#2f7bff] text-lg leading-none font-bold text-white transition-colors hover:bg-[#5a9bff] active:bg-[#1f63d8]"
    :class="side === 'left' ? 'rounded-l-lg' : 'rounded-r-lg'"
    title="PhraseDock"
    @click="api.toggleDock()"
  >
    {{ side === 'left' ? '«' : '»' }}
  </button>
</template>
