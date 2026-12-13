# Contributing to Free Blur Content

Thanks for helping. This guide explains how to set up the project and how to send a change. The short version for AI coding agents is in [AGENTS.md](AGENTS.md).

## Before you start

Free Blur Content protects people's private information, so the rules are strict. Please read these first:

- **Privacy comes first.** The extension must never send data anywhere. A change that adds network code, telemetry, or remote scripts will not be merged, even if it is useful. See [PRIVACY.md](PRIVACY.md).
- **Keep permissions minimal.** Adding a permission or a host permission needs a maintainer decision before you write code.
- **Clean-room rule.** Do not copy, unpack, or inspect the DataBlur extension or its source. You can use the public store listing as a feature reference.

If you are not sure whether an idea fits, open an issue first. It saves you time.

## Set up your machine

You need Node.js 24 or later, npm, and Chrome, Brave, or another Chromium-based browser. To test the Firefox build you also need Firefox 128 or later.

```sh
git clone <repository-url>
cd free-blur-content
npm ci
npm run check
```

`npm run check` runs lint, typecheck, unit tests, build, and the network audit. If it passes, your setup works.

For the end-to-end tests, see the [Development section of the README](README.md#development).

## Find something to work on

- Look for issues labeled `good first issue` or `help wanted`.
- Try the extension on pages you use, and note what it blurs by mistake or misses. A clear report with a sample text (use fake values, never real secrets) is useful.
- Add a detector for a kind of private text we do not cover yet. See the guide below.

## Make a change

1. Fork the repository and create a branch with a short name, such as `fix/card-prefix` or `feat/profile-export-size`.
2. Make the smallest change that solves the problem.
3. Add or update tests. Unit tests go in `tests/<area>/`. Browser behavior goes in `tests/e2e/`.
4. Update the docs if behavior, permissions, storage keys, or messages changed. The files are [README.md](README.md), [PRIVACY.md](PRIVACY.md), and [docs/architecture.md](docs/architecture.md).
5. Add a line under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md) if a user would notice the change. See [docs/versioning.md](docs/versioning.md) for how changes map to version numbers.
6. Run `npm run check`. For browser changes, also run `npm run test:e2e`. Browser changes touch the content script, the background, the popup, or the options page.
7. Open a pull request. Fill in the template.

### Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/). Examples:

- `feat(detectors): add IBAN check for Norway`
- `fix(content): keep text nodes when a scan repeats`
- `docs(privacy): explain the hash used for element blurs`

Keep the subject under 72 characters. Write the body when the reason for the change is not obvious.

## Versions and the changelog

The version is set in one place, the `version` field of `package.json`. Do not edit the version in other files. The release command updates them.

To record a change, add a bullet under the right section of `## [Unreleased]`. The section you pick sets the minimum bump:

- `### Added`, `### Changed`, and `### Deprecated` need a MINOR bump.
- `### Removed` needs a MAJOR bump. Mark breaking changes with `**BREAKING:**` at the start of the bullet.
- `### Fixed` and `### Security` need a PATCH bump.

Run `npm run check:version` to confirm the version, the lock file, the manifest, and the changelog agree. Maintainers publish releases with `npm run release`, as described in [docs/versioning.md](docs/versioning.md).

## Add a detector

A detector finds one kind of private text. It is a pure function, so it is easy to test.

1. Create `src/detectors/<name>.ts`. Export a `Detector` object with an `id`, a list of `categories`, and a `detect(input)` function. The function returns `Match` objects with `start`, `end`, and `text`.
2. Add the category to `CATEGORIES` in `src/shared/types.ts` only if it is new. Set its default in `DEFAULT_SETTINGS` in `src/shared/constants.ts`.
3. Register the detector in `src/detectors/index.ts`.
4. Write tests in `tests/detectors/<name>.test.ts`. Include:
   - valid examples that must match,
   - invalid examples that must not match,
   - false-positive cases, such as order numbers, dates, UUIDs, and version strings.
   Use fake values only. The AWS example key `AKIAIOSFODNN7EXAMPLE` and the test card `4111 1111 1111 1111` are safe to use.
5. If the regex is complex, add an adversarial test. Run it on a long input of the same characters and check that it finishes quickly.
6. Update the detector table in [README.md](README.md) and the category list in [CHANGELOG.md](CHANGELOG.md).

## Tests

- `npm test` runs the unit tests with Vitest.
- `npm run test:e2e` runs the browser tests with Playwright against the built extension. Run `npm run build` first.
- Do not disable or skip a failing test to make a change pass. If a test is wrong, explain why in the pull request.

## Code style

- The first line of every source file is `// SPDX-License-Identifier: AGPL-3.0-or-later`.
- The project avoids code comments. The exception is a directive that a tool needs.
- TypeScript is strict. Do not use `any`.
- Run `npm run lint` and `npm run typecheck`. Do not change lint rules to make a check pass.

## Pull request checklist

Before you ask for review, check that:

- `npm run check` passes.
- `npm run test:e2e` passes if your change touches the browser parts.
- Behavior, permissions, storage, and message changes are documented.
- The CHANGELOG has an entry if users will notice the change.
- The change does not add network code, telemetry, or a new permission.

## Review

A maintainer reviews each pull request. We may ask for changes. Please reply to comments, or say why you disagree. We aim to review new pull requests within a week. This is a volunteer project, so some reviews take longer.

## Security issues

Do not open a public issue for a security problem. Follow [SECURITY.md](SECURITY.md).

## Licensing of contributions

Free Blur Content is licensed under AGPL-3.0-or-later. By submitting a contribution, you agree that it is licensed under the same terms. You keep the copyright to your work.

## Code of conduct

Everyone who takes part in this project agrees to the [Code of Conduct](CODE_OF_CONDUCT.md).
