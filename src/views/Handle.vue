<script setup>
import { ref, onMounted } from 'vue'

// The tab stuck to the side of the chat app: a smiling chat bubble whose tail points at that app.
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
    class="group grid h-full w-full place-items-center bg-[#2f7bff] transition-colors hover:bg-[#5a9bff] active:bg-[#1f63d8]"
    :class="side === 'left' ? 'rounded-l-lg' : 'rounded-r-lg'"
    title="PhraseDock"
    @click="api.toggleDock()"
  >
    <svg
      viewBox="0 0 24 24"
      class="h-5 w-5 motion-safe:transition-transform motion-safe:group-hover:scale-110"
      :class="side === 'left' ? '-scale-x-100' : ''"
      aria-hidden="true"
    >
      <path fill="#fff" d="M12 2.5C6 2.5 2 6.3 2 11.3c0 2.3.9 4.4 2.4 5.9L3.3 22l5.4-2.3c1 .3 2.1.4 3.3.4 6 0 10-3.8 10-8.8s-4-8.8-10-8.8Z" />
      <g fill="#1d4f9e">
        <circle cx="8.4" cy="10" r="1.7" />
        <circle cx="15.6" cy="10" r="1.7" />
      </g>
      <path fill="none" stroke="#1d4f9e" stroke-width="1.8" stroke-linecap="round" d="M9.2 13.8q2.8 2.8 5.6 0" />
      <g fill="#ff8fb0">
        <circle cx="5.7" cy="13.4" r="1.6" />
        <circle cx="18.3" cy="13.4" r="1.6" />
      </g>
    </svg>
  </button>
</template>
