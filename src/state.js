// One reactive object shared by every component. Main process owns the file on disk;
// each window keeps a live copy and pushes changes back through the preload API.
import { reactive } from 'vue'

export const state = reactive({ ready: false, settings: {}, categories: [] })

const plain = (v) => JSON.parse(JSON.stringify(v)) // strip Vue proxies before crossing IPC

function apply(d) {
  state.settings = d.settings
  state.categories = d.categories
}

export async function init() {
  apply(await window.api.getData())
  window.api.onData(apply)
  state.ready = true
}

export function saveSettings(partial) {
  Object.assign(state.settings, partial)
  window.api.update({ settings: plain(partial) })
}

export function saveCategories() {
  window.api.update({ categories: plain(state.categories) })
}

export const uid = () => crypto.randomUUID()
