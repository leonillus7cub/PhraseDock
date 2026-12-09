# Code signing (removing the "Unknown publisher" warning)

Windows SmartScreen only trusts installers signed with a certificate issued to a verified publisher.
PhraseDock is open source (MIT), so it can use the free **SignPath Foundation** programme.

## Steps (the owner does 1, 2 and 6 personally: they need an identity)

1. Apply at https://signpath.org/ (Open Source / "Foundation" application). Give the repository
   `https://github.com/leonillus7cub/PhraseDock`, licence MIT, and say releases are built by GitHub Actions
   (`.github/workflows/release.yml`).
2. When approved, SignPath creates the project and a *signing policy*. Use these slugs, or change them in the
   workflow: project `phrasedock`, policy `release-signing`.
3. In the GitHub repository: Settings > Secrets and variables > Actions
   - Variable `SIGNPATH_ORGANIZATION_ID` = the organisation id shown in SignPath
   - Secret `SIGNPATH_API_TOKEN` = an API token created in SignPath
4. SignPath requires a short *Code signing policy* section on the project page (README). Add it only after
   approval, using the wording SignPath gives you (it names SignPath.io and the SignPath Foundation).
5. Push a tag, for example `git tag v0.1.2 && git push origin v0.1.2`. The workflow builds, signs and attaches
   the signed installer to the release.
6. Pushing a workflow file needs the GitHub CLI token to have the `workflow` scope:
   `gh auth refresh -s workflow` (it opens a browser for you to approve).

## Honest notes

- A new certificate can still show a SmartScreen prompt for a while until enough people have installed the app.
- Until signing is approved, releases stay unsigned and show "Unknown publisher" (Run anyway).

## What SignPath Foundation requires (from https://signpath.org/terms)

- OSI-approved licence (MIT: done), no malware, no proprietary code, actively maintained, already released (done: v0.1.x), functionality described on the download page (done: website + README).
- The **publisher shown by Windows is "SignPath Foundation"**, not a personal name. That is how the free programme works.
- Multi-factor authentication on both GitHub and SignPath for every team member.
- Team roles (one person can hold all three): authors, reviewers, approvers. Every release is approved manually in SignPath.
- Every signed binary must carry the project name and the same version (done: `build/afterPack.js` stamps `PhraseDock.exe`; the installer carries it too).
- A **"Code signing policy"** section on the project home page and the download/release pages.
- The project may not collect user data without a privacy policy. PhraseDock sends nothing anywhere except its own update check to GitHub, and only when you click Check for updates.

### Text to add to README.md AFTER approval (do not add before: it would be untrue)

```
## Code signing policy

Free code signing provided by [SignPath.io](https://signpath.io), certificate by [SignPath Foundation](https://signpath.org).

- Authors, reviewers and approvers: [leonillus7cub](https://github.com/leonillus7cub)
- Privacy policy: This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it. (The only network request is the optional "Check for updates", which asks GitHub for the latest release.)
```
