import { reactive } from 'vue'

// name -> data URL thumbnail, loaded on demand from the main process
const cache = reactive({})
export function thumb(name) {
  if (!name) return ''
  if (!(name in cache)) {
    cache[name] = ''
    window.api.imageThumb(name).then((u) => (cache[name] = u))
  }
  return cache[name]
}
