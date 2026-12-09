// In-app updater: asks GitHub for the latest release, downloads the installer (with progress),
// checks its SHA-256 when GitHub provides one, then runs it silently and relaunches the app.
// User data lives in %APPDATA%/phrasedock, which the installer never touches, so nothing is lost.
const { app, net } = require('electron')
const fs = require('fs')
const os = require('os')
const path = require('path')
const crypto = require('crypto')
const { spawn } = require('child_process')

const REPO = 'leonillus7cub/PhraseDock'
const API = `https://api.github.com/repos/${REPO}/releases/latest`
// the installer may only come from this repository's own release downloads
const ASSET_PREFIX = `https://github.com/${REPO}/releases/download/`

const parse = (v) => String(v).replace(/^v/i, '').split('-')[0].split('.').map((n) => parseInt(n, 10) || 0)
function isNewer(remote, local) {
  const a = parse(remote)
  const b = parse(local)
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0)
  }
  return false
}

async function check() {
  const res = await net.fetch(API, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'PhraseDock-updater' } })
  if (res.status === 404) return { current: app.getVersion(), available: false } // no release yet
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`)
  const rel = await res.json()
  const asset = (rel.assets || []).find((a) => /\.exe$/i.test(a.name) && a.browser_download_url.startsWith(ASSET_PREFIX))
  const latest = String(rel.tag_name || '').replace(/^v/i, '')
  const info = { current: app.getVersion(), latest, available: !!asset && isNewer(latest, app.getVersion()), notes: rel.body || '' }
  if (asset) Object.assign(info, { url: asset.browser_download_url, size: asset.size, sha256: String(asset.digest || '').replace(/^sha256:/, '') })
  return info
}

let busy = false
// onProgress({ phase: 'downloading'|'verifying'|'installing', percent, received, total })
async function install(info, onProgress) {
  if (busy) throw new Error('An update is already in progress')
  if (!info?.url || !info.url.startsWith(ASSET_PREFIX)) throw new Error('Invalid update address')
  busy = true
  try {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phrasedock-update-'))
    const file = path.join(dir, 'PhraseDock-Setup.exe')
    const res = await net.fetch(info.url)
    if (!res.ok || !res.body) throw new Error(`Download failed (${res.status})`)
    const total = Number(res.headers.get('content-length')) || info.size || 0
    const hash = crypto.createHash('sha256')
    const out = fs.createWriteStream(file)
    let received = 0
    let last = 0
    const reader = res.body.getReader()
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      hash.update(value)
      if (!out.write(value)) await new Promise((r) => out.once('drain', r))
      received += value.length
      const now = Date.now()
      if (now - last > 80) {
        last = now
        onProgress({ phase: 'downloading', percent: total ? Math.min(99, (received / total) * 100) : 0, received, total })
      }
    }
    await new Promise((r, j) => out.end((e) => (e ? j(e) : r())))
    onProgress({ phase: 'verifying', percent: 100, received, total })
    if (info.sha256 && hash.digest('hex') !== info.sha256.toLowerCase()) {
      fs.rmSync(dir, { recursive: true, force: true })
      throw new Error('The downloaded file is damaged (checksum mismatch). Nothing was installed.')
    }
    onProgress({ phase: 'installing', percent: 100, received, total })
    // /S = silent, --force-run = start the app again when finished
    spawn(file, ['/S', '--force-run'], { detached: true, stdio: 'ignore' }).unref()
    setTimeout(() => app.exit(0), 900)
    return { ok: true }
  } finally {
    busy = false
  }
}

module.exports = { check, install, isNewer }
