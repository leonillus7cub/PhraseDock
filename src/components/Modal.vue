<script setup>
import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { t } from '../i18n'
import { COLORS } from '../colors'
import { thumb } from '../images'
import EmojiPicker from './EmojiPicker.vue'

// kind: 'phrase' (title + colour + content) | 'category' (single line) | 'confirm' (no input)
// For 'phrase', `value` is { title, text, color }.
const props = defineProps({ kind: String, title: String, value: { type: [String, Object], default: '' } })
const emit = defineEmits(['save', 'cancel'])

const text = ref(props.kind === 'phrase' ? props.value.text || '' : props.value)
const phraseTitle = ref(props.kind === 'phrase' ? props.value.title || '' : '')
const color = ref(props.kind === 'phrase' ? props.value.color || '' : '')
const image = ref(props.kind === 'phrase' ? props.value.image || '' : '')
const imageError = ref('')
const field = ref(null)
const titleEl = ref(null)
const pickerFor = ref(null) // 'title' | 'text' | null

onMounted(async () => {
  window.api.setFocusable(true) // we need the keyboard now
  await nextTick()
  setTimeout(() => field.value?.focus(), 60) // give the window a beat to become active
})
onBeforeUnmount(() => window.api.setFocusable(false))

// insert a string at the caret of an input/textarea, keeping v-model in sync
function insert(el, model, str) {
  const a = el.selectionStart ?? model.value.length
  const b = el.selectionEnd ?? a
  model.value = model.value.slice(0, a) + str + model.value.slice(b)
  nextTick(() => {
    el.focus()
    el.setSelectionRange(a + str.length, a + str.length)
  })
}
function pickEmoji(e) {
  if (pickerFor.value === 'title') insert(titleEl.value, phraseTitle, e)
  else insert(field.value, text, e)
  pickerFor.value = null
}
async function chooseImage() {
  const r = await window.api.pickImage()
  if (r?.error) imageError.value = t('imageFail')
  else if (r) (image.value = r.name), (imageError.value = '')
}
// Ctrl+V with an image on the clipboard attaches it instead of pasting nothing
async function onPaste(e) {
  const hasImage = [...(e.clipboardData?.items || [])].some((i) => i.type.startsWith('image/'))
  if (!hasImage) return
  e.preventDefault()
  const r = await window.api.imageFromClipboard()
  if (r) image.value = r.name
}
const addDivider = () => insert(field.value, text, '------------------------------')

function save() {
  if (props.kind === 'confirm') return emit('save')
  if (!text.value.trim() && !(props.kind === 'phrase' && image.value)) return
  if (props.kind === 'category') return emit('save', text.value.trim())
  emit('save', { title: phraseTitle.value.trim(), text: text.value, color: color.value, image: image.value })
}
</script>

<template>
  <div data-modal class="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-2" @pointerdown.self="emit('cancel')">
    <div class="w-full max-w-md rounded-xl border border-line bg-panel p-3 shadow-2xl" @keydown.esc="emit('cancel')">
      <h3 class="mb-3 text-sm font-semibold">{{ title }}</h3>
      <p v-if="kind === 'confirm'" class="mb-4 text-[13px] text-muted">{{ t('confirmDelete') }}</p>

      <template v-else-if="kind === 'phrase'">
        <!-- title + emoji -->
        <div class="mb-2 flex items-center rounded-lg border border-line bg-bg focus-within:border-accent">
          <input
            ref="titleEl"
            v-model="phraseTitle"
            :placeholder="t('titleOpt')"
            class="min-w-0 flex-1 bg-transparent p-2 text-[13px] outline-none"
          />
          <button class="px-2 text-base" :title="t('insertEmoji')" @click="pickerFor = pickerFor === 'title' ? null : 'title'">☺</button>
        </div>

        <!-- colour swatches -->
        <div class="mb-2 flex gap-1.5">
          <button
            v-for="c in COLORS"
            :key="c.hex"
            class="size-6 rounded-md border-2 transition-transform hover:scale-110"
            :class="color === c.hex ? 'border-accent' : 'border-white/20'"
            :style="{ background: c.hex }"
            :title="c.name"
            @click="color = color === c.hex ? '' : c.hex"
          />
        </div>

        <!-- content toolbar -->
        <div class="mb-1 flex gap-1 rounded-lg border border-line bg-bg/60 p-1 text-base">
          <button class="rounded px-2 py-0.5 hover:bg-panel2" :title="t('insertEmoji')" @click="pickerFor = pickerFor === 'text' ? null : 'text'">☺</button>
          <button class="rounded px-2 py-0.5 hover:bg-panel2" :title="t('addImage')" @click="chooseImage">🖼</button>
          <button class="rounded px-2 py-0.5 hover:bg-panel2" :title="t('insertDivider')" @click="addDivider">▤</button>
        </div>

        <!-- emoji picker -->
        <EmojiPicker v-if="pickerFor" class="mb-2" @pick="pickEmoji" />

        <!-- attached image -->
        <div v-if="image" class="mb-2 flex items-center gap-2 rounded-lg border border-line bg-bg p-1.5">
          <img v-if="thumb(image)" :src="thumb(image)" class="max-h-28 max-w-[70%] rounded object-contain" />
          <span v-else class="text-xs text-muted">…</span>
          <button class="ml-auto rounded px-2 py-1 text-xs text-muted hover:bg-panel2 hover:text-ink" @click="image = ''">✕ {{ t('removeImage') }}</button>
        </div>
        <p v-if="imageError" class="mb-2 text-xs text-red-400">{{ imageError }}</p>

        <textarea
          ref="field"
          v-model="text"
          rows="7"
          :placeholder="t('content')"
          class="mb-3 w-full resize-none rounded-lg border border-line bg-bg p-2 text-[13px] outline-none focus:border-accent"
          @keydown.ctrl.enter="save"
          @paste="onPaste"
        />
      </template>

      <template v-else>
        <div class="mb-2 flex items-center rounded-lg border border-line bg-bg focus-within:border-accent">
          <input
            ref="field"
            v-model="text"
            :placeholder="t('categoryName')"
            class="min-w-0 flex-1 bg-transparent p-2 text-[13px] outline-none"
            @keydown.enter="save"
          />
          <button class="px-2 text-base" :title="t('insertEmoji')" @click="pickerFor = pickerFor ? null : 'text'">☺</button>
        </div>
        <EmojiPicker v-if="pickerFor" class="mb-2" @pick="pickEmoji" />
        <div class="mb-2" />
      </template>

      <div class="flex justify-end gap-2 text-[13px]">
        <button class="rounded-md border border-line px-3 py-1.5 hover:bg-panel2" @click="emit('cancel')">
          {{ t('cancel') }}
        </button>
        <button
          class="rounded-md px-3 py-1.5 font-medium text-white"
          :class="kind === 'confirm' ? 'bg-danger' : 'bg-accent'"
          @click="save"
        >
          {{ kind === 'confirm' ? t('delete') : t('save') }}
        </button>
      </div>
    </div>
  </div>
</template>
