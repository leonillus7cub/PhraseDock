# Privacy Policy

_Last updated: 2026-12-09_

PhraseDock is a free, open-source Windows app (MIT licence) that stores your quick phrases on your computer and pastes them into the chat app or browser you are using. **It does not collect, sell or share any personal data.**

## Summary

- No account, no sign-in, no advertising, no analytics, no telemetry and no crash reporting.
- Your phrases, images and settings stay on your computer. They are never uploaded.
- The app makes network connections only to check for and download updates, and only when you click the button (details below).

## Data that stays on your computer

| What | Where | Why |
|---|---|---|
| Your categories, phrases and settings | `%APPDATA%\phrasedock\phrasedock.json` | So your phrases are there next time |
| Images you attach to phrases | `%APPDATA%\phrasedock\images\` | So image phrases can be sent |
| Backups and Excel exports you create | The place you choose | Only when you export |

PhraseDock never reads your chat messages. To attach itself beside a chat app or browser it only reads the name, position and window title of the program in front. That information is used on the spot and is not stored or sent anywhere. To send a phrase it briefly places the phrase on the Windows clipboard, presses paste (and Enter if you turned that on), then restores your previous clipboard text (setting "Auto-restore Previous Clipboard Text").

Uninstalling the app keeps your data folder so a reinstall finds your phrases. To remove everything, delete `%APPDATA%\phrasedock` or use Settings > Basic > Danger Zone before uninstalling.

## Network connections

PhraseDock connects to the internet only in these cases:

1. **Check for updates** (Settings > About), only when you click it. The app asks `api.github.com` for the latest PhraseDock release. GitHub receives the normal technical information any website receives (your IP address and a "PhraseDock-updater" user agent). No phrases or personal data are sent.
2. **Download and install an update**, only when you click it. The installer is downloaded from `github.com/leonillus7cub/PhraseDock/releases`, its checksum is verified, and then it is run.
3. **Links** (Website, GitHub, Report an issue) open in your normal browser, only when you click them.

GitHub's own privacy statement applies to those requests: https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement

## The website

The project website (https://phrasedock.vercel.app) is a static page hosted on Vercel. To show the newest version number and the right download link, your browser asks `api.github.com` for the latest release. The site has no cookies, no analytics and no tracking. Vercel and GitHub may keep ordinary server logs under their own policies.

## Children

PhraseDock does not collect data from anyone, including children.

## Changes

If this policy changes, the new version will be published in this file with a new date.

## Contact

Open an issue at https://github.com/leonillus7cub/PhraseDock/issues
