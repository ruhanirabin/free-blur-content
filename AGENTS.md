# AGENTS.md

Instructions for AI coding agents and for people who want the short version. Read this file before you change anything. [CONTRIBUTING.md](CONTRIBUTING.md) has the longer guide for human contributors.

## About the project

Free Blur Content is a Manifest V3 Chrome extension written in TypeScript. It blurs private text on web pages. Examples include email addresses, card numbers, and API keys. It also blurs content when a page starts a screen share. It runs only in the browser. It has no server, no telemetry, and no paid tier.

The product is AGPL-3.0-or-later. The privacy rules below are part of the product. Do not weaken them to make a feature easier.

## Commands

Run these from the repository root. Use `npm ci` once after cloning.

| Command | When to run it |
| --- | --- |
| `npm run check` | Before you say a task is done. It runs lint, typecheck, unit tests, build, and the network audit. |
| `npm test` | After any change to logic in `src/`. |
| `npm run check:version` | After any change to a version number or to the changelog. |
| `npm run build` | Before the network audit or the end-to-end tests. Writes `dist/`. |
| `npm run audit:network` | After any change to `src/`, `popup/`, `options/`, or `manifest.json`. |
| `npm run test:e2e` | After any change to `src/content/`, `src/background/`, `popup/`, `options/`, or `manifest.json`. Needs `dist/`. |

The end-to-end suite uses Playwright's Chromium. Some systems cannot start that browser. In that case, set `FBC_BROWSER_PATH` to a Chrome for Testing or Brave binary:

```sh
FBC_BROWSER_PATH=/path/to/chrome npm run test:e2e
```

## Privacy rules

Do not break any of these. The network audit checks most of them.

1. No network code in shipped source. Do not add `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `EventSource`, `importScripts`, remote script loading, or remote URLs.
2. No telemetry, analytics, or crash reporting.
3. Storage is `chrome.storage.local` only. Never use `chrome.storage.sync`.
4. The manifest keeps exactly these permissions: `storage`, `activeTab`, `scripting`, `contextMenus`, and `commands`. The only optional host permissions are `http://*/*` and `https://*/*`.
5. Never add `<all_urls>` or `host_permissions` to the manifest.
6. The donation link is the only external URL. It opens only from a click, in a new tab, with `noopener noreferrer`.
7. Do not log page text, matched text, or stored values. Log fixed messages only.
8. Password inputs are always blurred. Their values are never read.

## Clean-room rules

Free Blur Content is a clean-room implementation. Do not unpack, copy, port, or inspect the DataBlur extension package or its source. Use only the public listing and observed behavior as a feature reference. If a task needs a comparison with DataBlur code, stop and ask the maintainer.

## Code rules

- Put this license line first in every source file in `src/`, `popup/`, `options/`, `scripts/`, and `tests/`: `// SPDX-License-Identifier: AGPL-3.0-or-later`. In HTML, use the same text inside an HTML comment.
- Do not add comments to the code. The only exceptions are directives that a tool needs, such as `// @vitest-environment jsdom`.
- Use strict TypeScript. Do not use `any`.
- Do not use `console.log` in shipped code. `console.error` with a fixed message is allowed for unexpected failures.
- Keep the popup and options pages free of inline scripts, inline event handlers, and `style=` attributes. Attach events with `addEventListener`.
- Do not use `innerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, or `new Function`.
- Detectors are pure functions. They must not touch the DOM, `chrome.*`, or Node-only APIs.
- Detectors must run in linear time on hostile input. Add an adversarial test when you touch a regex.
- Do not add runtime dependencies without a strong reason. The project has none today.

## Where things live

| Path | Purpose |
| --- | --- |
| `manifest.json` | Extension manifest. Permissions are checked by tests and the audit. |
| `src/shared/` | Contracts used by every part: types, messages, constants. Changes here affect every package. |
| `src/detectors/` | Pure detectors, one file per kind of private text. Entry point: `index.ts`. |
| `src/content/` | Content script: scanning, blur engine, pick mode, DOM helpers, styles. |
| `src/content/share/` | Screen-share bridge (isolated world) and the MAIN-world `getDisplayMedia` hook. |
| `src/background/` | Service worker: message router, apply and cycle, badges, context menus, content script registration. |
| `src/storage/` | Typed storage modules for settings, site state, and profiles, plus a lock helper and schema checks. |
| `src/ui/` | Small helpers for the popup and options pages. |
| `popup/`, `options/` | Extension pages. Plain TypeScript and DOM, no framework. |
| `scripts/` | Build (`build.mjs`), network audit (`audit-network.mjs`), and version tools (`sync-version.mjs`, `check-version.mjs`, `release.mjs`, and the pure logic in `lib/`). |
| `tests/` | Vitest unit tests by area, and Playwright end-to-end tests in `tests/e2e/`. |
| `docs/` | Architecture and Chrome Web Store copy. |

Message routing, the storage layout, and the package map are in [docs/architecture.md](docs/architecture.md). Read that file before you change how messages flow between the service worker, the content script, and the pages.

## Working on a change

1. Read the code you will touch, and the tests next to it.
2. Make the smallest change that solves the problem. Keep unrelated formatting out of the diff.
3. Add or update tests. Put unit tests in `tests/<area>/`. Put browser behavior in `tests/e2e/`.
4. Run `npm run check`. For changes to the content script, the background, or the popup, also run `npm run test:e2e`.
5. If behavior, permissions, storage keys, or messages changed, update [README.md](README.md), [PRIVACY.md](PRIVACY.md), and [docs/architecture.md](docs/architecture.md) in the same change.
6. Add a line under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md) for anything a user would notice. The rules are in [docs/versioning.md](docs/versioning.md).

## Do not

- Commit, amend, push, tag, or open a pull request unless the user asks you to.
- Edit anything in `dist/`, `node_modules/`, or `.kilo/`. `dist/` is generated.
- Edit version numbers by hand. Use `npm run release` for a release. See [docs/versioning.md](docs/versioning.md).
- Add a new permission, a new host permission, or a new external URL without a maintainer decision.
- Skip hooks or lint rules to make a check pass.
- Store page content in `chrome.storage` in a new place without updating [PRIVACY.md](PRIVACY.md) first.

## Known decisions and gaps

- Text blurs store the literal text the user selected, so the extension can find it again. This is documented in PRIVACY.md. Changing it is a product decision.
- Element blurs store a 32-bit FNV-1a hash of the element text, not the text.
- Share detection only sees in-page `getDisplayMedia` calls.
- Frames that are not the top frame cannot clear saved blurs. They clear their own on-screen blurs only.
- The Chrome permission prompt and some popup clicks cannot be automated. Test them by hand.
- Extension icons are not added yet. The Chrome Web Store requires them before publishing.
- The donation URL in `src/shared/constants.ts` is a placeholder.

## Writing style for docs

Write in plain, direct English. Use short sentences and concrete examples. Explain a feature in terms of what the user sees and does. Do not use marketing claims that the code cannot back up.
