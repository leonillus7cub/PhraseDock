# PhraseDock

A free quick-phrase dock for Windows. Keep your reply phrases beside Telegram, WhatsApp, WeChat and other chat apps, and send any of them with one click.

**Website:** https://phrasedock.vercel.app · **Download:** [latest release](https://github.com/leonillus7cub/PhraseDock/releases/latest)

![PhraseDock panel](docs/img/dock.png)

## Features
- One-click send: pastes the phrase into the chat box, optionally presses Enter
- Docks beside the chat window (left or right); in other apps the panel tucks away but its tab stays on top; tray icon to show/hide
- Text and image phrases, categories, colours, drag-to-sort, right-click menu
- F1–F10 hotkeys, `{date}` `{time}` `{clipboard}` variables
- 6 languages, 8 themes, JSON / Excel backup
- Data stays in a local file (`%APPDATA%\phrasedock`)

## Develop
```powershell
git clone https://github.com/leonillus7cub/PhraseDock.git
cd PhraseDock
npm install
npm run dev     # run with hot reload
npm run dist    # build the Windows installer into ./release
```

Stack: Electron 33, Vue 3, Vite 6, Tailwind CSS v4. `electron/` is the main process (tray, docking, sending); `src/` is the UI.

## Website
The site is the static folder `docs/`, hosted on Vercel at https://phrasedock.vercel.app. Redeploy it with `npx vercel deploy --prod` from a copy of `docs/`.

Upload the installer from `release/PhraseDock Setup <version>.exe` as an asset of a GitHub Release so the Download button works.

## Privacy

PhraseDock collects no data. Everything stays on your computer. See the [Privacy Policy](PRIVACY.md) ([web version](https://phrasedock.vercel.app/privacy.html)).

## License

[MIT](LICENSE) © Morm Borenn
