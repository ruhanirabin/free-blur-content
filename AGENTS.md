# AGENTS.md

Instructions for AI coding agents and for people who want the short version. Read this file before you change anything. [CONTRIBUTING.md](CONTRIBUTING.md) has the longer guide for human contributors.

## About the project

Free Blur Content is a Manifest V3 Chrome extension written in TypeScript. It blurs private text on web pages. Examples include email addresses, card numbers, and API keys. It also blurs content when a page starts a screen share. It runs only in the browser. It has no server, no telemetry, and no paid tier.

The product is AGPL-3.0-or-later. The privacy rules below are part of the product. Do not weaken them to make a feature easier.

## Operating rules

1. **Think before coding.** For non-trivial changes, state assumptions and success criteria first. Ask when ambiguity would materially change the result.
2. **Prefer the smallest solution.** Do not add speculative features, single-use abstractions, unrelated cleanup, or unnecessary dependencies.
3. **Make surgical changes.** Read the relevant exports, callers, shared utilities, and tests first. Preserve user changes and match repository style.
4. **Use evidence.** Let code handle deterministic work. Check current official documentation before integrating external platforms or APIs.
5. **Surface conflicts.** Choose between contradictory patterns using recency, tests, and codebase fit. Explain the choice instead of blending them.
6. **Verify intent.** Run the narrowest relevant check first, then broader checks when shared behavior changes. Tests should protect the changed contract.
7. **Fail loudly.** Report skipped, failed, or blocked verification, missing credentials or tools, and remaining uncertainty. Never claim a check passed unless it ran successfully.
8. **Checkpoint significant work.** Keep an accurate account of what changed, what passed, and what remains.
9. **Respect context budgets.** Read the smallest set of files and docs that answers the question. Summarize long output instead of carrying it forward.

## Commands

Run these from the repository root. Use `npm ci` once after cloning.

| Command | When to run it |
| --- | --- |
| `npm run check` | Before you say a task is done. It runs lint, typecheck, unit tests, both builds, packaging of both ZIPs, and the network audit. |
| `npm run check:version` | After any change to a version number or to the changelog. |
| `npm run build` | Before the network audit or the end-to-end tests. Writes the Chrome build to `dist/`. |
| `npm run build:firefox` | Before packaging or testing the Firefox build. Writes the Firefox build to `dist-firefox/`. |
| `npm run package` | After both builds. Writes `release/free-blur-content-X.Y.Z.zip` from `dist/` and `release/free-blur-content-firefox-X.Y.Z.zip` from `dist-firefox/`. |
| `npm run release -- <bump>` | To cut a version. Updates the version files and moves `[Unreleased]` into a dated section. |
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

## Task-specific context routing

Read only the rows that match the task. A plain mention of a technology does not require loading its context.

| Task involves | Required context |
| --- | --- |
| Message routing, storage layout, package boundaries | [docs/architecture.md](docs/architecture.md) |
| Version numbers, changelog, releasing | [docs/versioning.md](docs/versioning.md) |
| Chrome Web Store listing, submission, review feedback | [docs/chrome-web-store.md](docs/chrome-web-store.md) |
| Privacy claims, permissions, data handling | [PRIVACY.md](PRIVACY.md) |
| Architecture or trade-off decisions | "Known decisions and gaps" below, plus the relevant source and tests |

If no row matches, inspect the source directly; do not load unrelated context.

## Working on a change

1. Read the code you will touch, and the tests next to it.
2. Make the smallest change that solves the problem. Keep unrelated formatting out of the diff.
3. Add or update tests. Put unit tests in `tests/<area>/`. Put browser behavior in `tests/e2e/`.
4. Run `npm run check`. For changes to the content script, the background, or the popup, also run `npm run test:e2e`.
5. If behavior, permissions, storage keys, or messages changed, update [README.md](README.md), [PRIVACY.md](PRIVACY.md), and [docs/architecture.md](docs/architecture.md) in the same change.
6. Add a line under `## [Unreleased]` in [CHANGELOG.md](CHANGELOG.md) for anything a user would notice. The rules are in [docs/versioning.md](docs/versioning.md).

## Durable project context

Update documentation when work changes architecture, permissions, storage keys, messages, user-facing behavior, or known risks. Do not document discarded experiments or trivial formatting changes.

- Keep this file and [README.md](README.md) concise and current.
- Put architecture detail in [docs/architecture.md](docs/architecture.md), not here.
- Put per-version detail in [CHANGELOG.md](CHANGELOG.md).
- Put durable trade-offs in "Known decisions and gaps" below.

## Keeping this file current

This file is meant to improve over time. When you find a rule that would have prevented a mistake, a stale instruction, or a missing decision:

1. Propose a small edit to this file in your final summary, or make it if the user asked you to maintain the docs.
2. Keep entries short and present-tense. Remove or tighten rules that no longer hold.
3. Move detail out of this file into `docs/` when a section grows past a short list.
4. Do not duplicate what the code, tests, or git history already enforce.

## SilverBullet project record (optional)

This section applies only if the maintainer's SilverBullet space is available on this machine (for example `/home/rabin/remote-sync/silverbullet/` exists, or the SilverBullet MCP tools are connected). If it is not available, skip this section silently and do not treat it as an error.

When it is available and a milestone was reached (release, store submission, notable feature or architecture change):

1. Read `/home/rabin/remote-sync/silverbullet/AGENTS.md` first and follow its conventions.
2. Update `Projects/Free Blur Content.md` in the space (create it if missing, following the space's project-page conventions).
3. Add a dated entry to `Journal/Daily/YYYY-MM-DD.md`.
4. Preserve frontmatter and `[[Wiki Links]]`, and verify both pages after editing.

The SilverBullet space is synchronized storage, not a Git checkout of this repository. Never copy secrets or page content from this repo into the space.

## Do not

- Commit, amend, push, tag, or open a pull request unless the user asks you to.
- Edit anything in `dist/`, `dist-firefox/`, `node_modules/`, or `.kilo/`. Build folders are generated.
- Edit version numbers by hand. Use `npm run release` for a release. See [docs/versioning.md](docs/versioning.md).
- Add a new permission, a new host permission, or a new external URL without a maintainer decision.
- Skip hooks or lint rules to make a check pass.
- Store page content in `chrome.storage` in a new place without updating [PRIVACY.md](PRIVACY.md) first.

## Known decisions and gaps

- Auto-detect reads the value of text-like inputs and text areas in memory so it can blur the whole field when the value matches. It never changes or stores those values. Password inputs are still always blurred and their values are never read.
- Text blurs store the literal text the user selected, so the extension can find it again. This is documented in PRIVACY.md. Changing it is a product decision.
- Element blurs store a 32-bit FNV-1a hash of the element text, not the text.
- A broad "generic IDs and codes" category is deferred. The idea is to catch passports, national IDs, serials, and nonstandard API keys by blurring any mixed letter-and-digit token that does not look like a word. Without a dictionary it cannot tell an ID from a SKU (`RTX4090`) or an order reference, and pure-digit IDs look like order numbers, so it would need to be off by default and expect over-blurring. The rough rules discussed: one token, length 7 to 40, at least 3 digits and 2 letters or two grouped segments (`EB-000000-AAE`), skipping version strings, dates, IPs, domains, and hex colors, with pure digits left out of the first version.
- Share detection only sees in-page `getDisplayMedia` calls.
- The content script cloaks the page with `opacity: 0` at `document_start` and lifts the cloak after the initial scan and blur pass, or immediately for excluded or disabled sites, or after a 3-second fail-safe. A brief blank flash on load is accepted by design.
- Frames that are not the top frame cannot clear saved blurs. They clear their own on-screen blurs only.
- The floating toolbar is hidden by default and its open state is never persisted. X cancels an active pick, leaves edit mode, and hides the bar without removing blurs.
- Excluded hosts match exactly, so `example.com` and `www.example.com` are separate entries. Excluding an already-running page suspends its effects without deleting saved blurs; a page loaded excluded needs reload after unexcluding.
- Blur counts per tab are summed across frames in service-worker memory. After a worker restart, live frames republish their cached count on the 15-second heartbeat.
- The Chrome permission prompt and some popup clicks cannot be automated. Test them by hand.
- The extension icon lives in `assets/icon.svg`, with PNG sizes in `assets/icons/` made by `node scripts/icons.mjs`. It needs ImageMagick (`magick`).
- The donation URL in `src/shared/constants.ts` is a Stripe payment link. It is the only external URL; changing it only changes clicks, not code paths.
- Every tagged release ships two ZIPs under one tag and one GitHub Release. The Chrome ZIP keeps its name, `free-blur-content-X.Y.Z.zip`, built from `dist/`. The Firefox ZIP is `free-blur-content-firefox-X.Y.Z.zip`, built from `dist-firefox/`. The Firefox manifest differs from the Chrome one: it uses `background.scripts` (an event page), it carries `browser_specific_settings.gecko`, and it has no `minimum_chrome_version`, and it drops the `commands` permission (Firefox does not support it; the `commands` manifest key works without it). The Firefox build needs Firefox 140 or later (`world: 'MAIN'` script registration landed in 128, and `data_collection_permissions` needs 140). The Firefox build is sideloaded as a temporary add-on until the add-on is listed on addons.mozilla.org (AMO); the listing is pending.

## Writing style for docs

Write in plain, direct English. Use short sentences and concrete examples. Explain a feature in terms of what the user sees and does. Do not use marketing claims that the code cannot back up.
