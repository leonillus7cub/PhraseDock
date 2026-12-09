// electron-builder's own icon/signing tool can't be unpacked here (needs symlink rights),
// so we stamp the icon and the version information onto the exe with rcedit directly.
// The version strings matter for code signing: every signed binary must name this project, not "Electron".
const { execFileSync } = require('child_process')
const path = require('path')
exports.default = async (ctx) => {
  const info = ctx.packager.appInfo
  const exe = path.join(ctx.appOutDir, `${info.productFilename}.exe`)
  const set = (k, v) => ['--set-version-string', k, v]
  execFileSync(path.join(__dirname, 'rcedit-x64.exe'), [
    exe,
    '--set-icon', path.join(__dirname, '..', 'electron', 'icon.ico'),
    ...set('ProductName', info.productName),
    ...set('FileDescription', info.productName + ' - quick phrases that dock beside your chat app'),
    ...set('CompanyName', 'Morm Borenn'),
    ...set('LegalCopyright', 'Copyright (c) 2026 Morm Borenn. MIT License'),
    ...set('OriginalFilename', info.productFilename + '.exe'),
    ...set('InternalName', info.productFilename),
    '--set-product-version', info.version,
    '--set-file-version', info.version,
  ])
}
