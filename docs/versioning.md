# Versioning

Free Blur Content uses [Semantic Versioning 2.0.0](https://semver.org/). A version has three numbers: `MAJOR.MINOR.PATCH`. This page explains where the version is kept, how to pick the next number, and how the changelog fits in.

## One source of truth

The only place the version is typed is the `version` field in `package.json`. Every other file either copies that value or checks it.

| Where | How it gets the version |
| --- | --- |
| `package.json` | You change it only through `npm run release`. This is the source of truth. |
| `package-lock.json` | npm updates it when the version changes. The consistency check fails if it does not match. |
| `manifest.json` | The `version` hook of `npm version` copies the value in, through `scripts/sync-version.mjs`. |
| `dist/manifest.json` | The build writes the value from `package.json`. |
| `dist-firefox/manifest.json` | The Firefox build writes the value from `package.json` the same way. |
| `CHANGELOG.md` | The newest release heading must match `package.json`. |
| Options page footer | Reads the version from the installed extension when the page opens. |

Do not type a version into these files by hand. Run `npm run check:version` to confirm that they all agree. The check also runs as part of `npm run check`.

## Rules for choosing a bump

The changelog sets the minimum bump. Each section in `## [Unreleased]` maps to one bump level:

| Changelog section | Minimum bump | Meaning |
| --- | --- | --- |
| `### Added` | MINOR | A new feature, detector, or category. |
| `### Changed` | MINOR | Behavior that users can notice has changed. |
| `### Deprecated` | MINOR | A feature still works but will be removed later. |
| `### Removed` | MAJOR | A feature, setting, or category is gone. |
| `### Fixed` | PATCH | A bug fix, including a detector fix. |
| `### Security` | PATCH | A fix for a security problem. |
| Any entry starting with `**BREAKING:**` | MAJOR | Users or stored data must change something. |

The release command refuses a bump that is smaller than the entries need. A larger bump is always allowed.

### The 0.x rule

While the MAJOR number is `0`, these rules apply:

- A breaking change goes in a MINOR release. The entry still starts with `**BREAKING:**`, so users can see it.
- A PATCH release contains fixes only.
- `1.0.0` is the first release where the storage format, the message contract, and the permission list are treated as stable.

After `1.0.0`, the table above applies without this exception.

### Examples

| Change | While 0.x | From 1.0.0 |
| --- | --- | --- |
| Add a detector for a new kind of secret | MINOR | MINOR |
| Fix a false positive in the card detector | PATCH | PATCH |
| Turn a category on by default | MINOR | MINOR |
| Add a permission or host permission | MINOR, marked BREAKING, needs a maintainer decision | MAJOR |
| Remove a setting or a category | MINOR, marked BREAKING | MAJOR |
| Change the profile export format so old files stop loading | MINOR, marked BREAKING | MAJOR |
| Fix a security problem | PATCH | PATCH |
| Change tests, docs, or internal code with no user-visible change | Nothing to record | Nothing to record |

Adding a permission is marked BREAKING because Chrome disables an extension after an update adds a permission, until the user approves it.

## Writing changelog entries

- Write for the user. Say what changed for them, not how the code changed.
- Use one change per bullet. Start the bullet with the thing that changed or with a verb.
- Put `**BREAKING:**` at the start of a bullet when a user must act.
- Do not leave a section heading without bullets. The check rejects empty sections.
- Write dates in ISO form, `YYYY-MM-DD`.

Example:

```markdown
## [Unreleased]

### Added

- Auto-detect now checks IBANs in cross-origin frames.

### Fixed

- Scans no longer replace text nodes that the page still uses.
```

Sections go in this order. Added comes first, then Changed, Deprecated, Removed, Fixed, and Security.

## Release steps

1. Make sure `## [Unreleased]` lists every change a user would notice, grouped under the right section.
2. Preview the release:

   ```sh
   npm run release -- minor --dry-run
   ```

   Use `patch`, `major`, or an exact version such as `0.4.0` instead of `minor`.

3. Create the release:

   ```sh
   npm run release -- minor
   ```

   The command checks the changelog and the required bump. It then runs `npm version`, which updates `package.json`, `package-lock.json`, and `manifest.json`. It writes the dated release section, and it runs the consistency check. If the changelog ends with compare links, the command also moves the `[Unreleased]` link and adds a link for the new version.

4. Run the full check. It builds `dist/` and `dist-firefox/`, then packages the installable ZIPs:

   ```sh
   npm run check
   npm run package
   ```

   `npm run package` writes two ZIPs from the build folders:

   - `release/free-blur-content-X.Y.Z.zip`, built from `dist/`, for Chrome.
   - `release/free-blur-content-firefox-X.Y.Z.zip`, built from `dist-firefox/`, for Firefox.

   Each archive mirrors its build folder only, with `manifest.json` at the root. Source files, `.git`, `.kilo`, tests, and tooling are never included. The Chrome ZIP loads directly through `chrome://extensions`. The Firefox ZIP loads through `about:debugging` as a temporary add-on.

5. Review the diff. Commit it as `chore(release): X.Y.Z`. Then create the tag `vX.Y.Z`.
6. Push the commit and the tag:

   ```sh
   git push origin main
   git push origin vX.Y.Z
   ```

   The tag starts [`.github/workflows/release.yml`](../.github/workflows/release.yml). The workflow runs the checks, rebuilds both ZIPs from `dist/` and `dist-firefox/`, writes release notes from that exact version's changelog section, and publishes one GitHub Release titled `Free Blur Content vX.Y.Z` with both ZIPs attached.

7. The release is listed at `https://github.com/ruhanirabin/free-blur-content/releases`. The newest Chrome ZIP is always at `https://github.com/ruhanirabin/free-blur-content/releases/latest/download/free-blur-content-X.Y.Z.zip`. The newest Firefox ZIP is at `https://github.com/ruhanirabin/free-blur-content/releases/latest/download/free-blur-content-firefox-X.Y.Z.zip`. Chrome testers load the Chrome ZIP through `chrome://extensions` after unzipping it. Firefox testers load the Firefox ZIP through `about:debugging` after unzipping it, using **This Firefox** and **Load Temporary Add-on**. Firefox removes temporary add-ons when it restarts, which is expected.

If the workflow fails, fix the cause and delete the tag before pushing it again. Do not create the GitHub Release by hand while a workflow run is in progress.

## Common failures

| Message | What to do |
| --- | --- |
| `[Unreleased] has no entries` | Add the change under `## [Unreleased]`. |
| `needs a minor bump or larger` | Run the release command with the bump the message names. |
| `manifest.json version is ...` | Run `npm run version`. |
| `package-lock.json root version ...` | Run `npm install --package-lock-only`. |
| `latest release is ...` | Make the newest release heading match `package.json`, or use the release command. |
| `must look like MAJOR.MINOR.PATCH` | Use a plain version with no `-beta` or `+build` tag. |

## Why there are no pre-release tags

Chrome reads the `version` field as up to four dot-separated numbers. It rejects tags such as `1.0.0-beta.1`. This project uses plain `MAJOR.MINOR.PATCH` versions only. Work that is not released yet stays under `## [Unreleased]` until a release is made.
