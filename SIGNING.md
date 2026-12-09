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
