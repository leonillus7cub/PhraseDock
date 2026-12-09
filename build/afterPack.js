// electron-builder's own icon/signing tool can't be unpacked here (needs symlink rights),
// so we stamp the icon onto the exe with rcedit directly.
const { execFileSync } = require('child_process')
const path = require('path')
exports.default = async (ctx) => {
  const exe = path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.exe`)
  execFileSync(path.join(__dirname, 'rcedit-x64.exe'), [exe, '--set-icon', path.join(__dirname, '..', 'electron', 'icon.ico')])
}
