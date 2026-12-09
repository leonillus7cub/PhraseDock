<script setup>
const props = defineProps({ modelValue: Boolean, label: String, disabled: Boolean })
const emit = defineEmits(['update:modelValue'])
// The box is drawn purely from modelValue, so what you see is always the saved state.
const toggle = () => !props.disabled && emit('update:modelValue', !props.modelValue)
</script>

<template>
  <button
    type="button"
    role="checkbox"
    :aria-checked="modelValue"
    :disabled="disabled"
    class="flex w-full items-center gap-2.5 py-1.5 text-left text-[13px] outline-none"
    :class="disabled ? 'opacity-40' : 'cursor-pointer'"
    @click="toggle"
  >
    <span
      class="grid size-4 shrink-0 place-items-center rounded border text-[11px] leading-none text-white"
      :class="modelValue ? 'border-accent bg-accent' : 'border-line bg-bg'"
    >
      <span v-if="modelValue">✓</span>
    </span>
    {{ label }}
  </button>
</template>
