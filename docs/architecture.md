# Architecture

Free Blur Content is a Manifest V3 extension. It has a service worker, two content scripts (one isolated, one in the page's main world), a popup, and an options page. The build is in `scripts/build.mjs`. It bundles five entry points with esbuild and writes them to `dist/`. The version tools are in `scripts/` too. They keep the version in `package.json`, `manifest.json`, and `CHANGELOG.md` in step. See [versioning.md](versioning.md).

## Packages

| Path | Role |
| --- | --- |
| `src/shared/` | Contracts shared by every context: `types.ts` (categories, matches, blur records, settings, profiles), `messages.ts` (the typed message union and the `sendMessage` helper), and `constants.ts` (storage keys, default settings, the share event names, and `DONATION_URL`). |
| `src/detectors/` | Pure detector functions with no DOM access. `index.ts` runs the enabled detectors, drops overlapping matches (longest first), and returns the rest in order. |
| `src/content/` | The blur engine and the DOM work: `cloak.ts` (document_start opacity cloak that hides the page until the first scan finishes; released early for excluded or disabled sites, and by a 3-second fail-safe), `engine.ts` (scan, add, remove, clear, suspend for exclusions, pick, auto-detect on and off, and the immediate, time-budgeted MutationObserver; batches are processed synchronously and anything past a 50 ms budget is deferred in chunks), `dom.ts` (text node walking, range wrapping and unwrapping, selectors, the FNV-1a fingerprint, and rendered-blur helpers), `styles.ts` (the adopted stylesheet), `pick.ts` (element and region picker), `toolbar.ts` (the hidden-by-default floating bar), `edit.ts` (the outline layer shown while the toolbar is open), and `index.ts` (the content script entry, its exclusion gate, its message handler, and storage change handling). |
| `src/content/share/` | Screen-share automation. `main-world.ts` runs in the MAIN world and wraps `navigator.mediaDevices.getDisplayMedia`. It dispatches `fbc:share-started` and `fbc:share-ended`. `bridge.ts` runs in the isolated world. It listens for those events, shows the veil, runs the scan, and sends `share:started` and `share:ended`. |
| `src/background/` | The service worker. `index.ts` wires listeners for messages, commands, context menus, permissions, storage changes, and tab events. `actions.ts` holds the command, context-menu, and tab handlers. `router.ts` dispatches messages. `tabMessaging.ts` sends messages to tabs and handles missing receivers. `registration.ts` registers content scripts and applies `excludeMatches` from the excluded sites setting. `applyProfile.ts` applies and cycles profiles. `badge.ts` manages the LIVE badge and the blur count badge, with LIVE taking priority. `frameCounts.ts` sums per-frame blur counts for a tab. |
| `src/storage/` | Typed access to `chrome.storage.local`: `chromeStorage.ts` (the get and set wrapper), `settings.ts`, `site.ts` (per-origin state under `site:<origin>`), and `profiles.ts` (the profile store, schema v1, import and export validation, and cycling). |
| `popup/` | The toolbar popup. Plain TypeScript and HTML, with no framework and no inline script. It reads the active tab's origin from `src/ui/activeTab.ts`. |
| `options/` | The options page. Global settings, category toggles, profile management, and the donation link. |
| `src/ui/` | Small helpers used by the popup and options: DOM helpers, status messages, profile list logic, and formatting. |

## Storage keys

| Key | Owner | Contents |
| --- | --- | --- |
| `settings` | `src/storage/settings.ts` | Global settings, including the excluded host list, the keyword list, and the toolbar auto-open flag. |
| `site:<origin>` | `src/storage/site.ts` | Blur records and the optional per-site `autoDetect` and `shareDetection` overrides. |
| `profiles` | `src/storage/profiles.ts` | Profile store: profiles and `lastAppliedId`. |

All keys live in `chrome.storage.local`.

## Message routing

Messages are typed in `src/shared/messages.ts`. Every response is an `ApiResult`, either `{ ok: true, data }` or `{ ok: false, error }`.

| Message | Sent from | Handled by | Delivered to |
| --- | --- | --- | --- |
| `settings:get`, `settings:set` | popup, options | service worker, `storage/settings.ts` | storage only |
| `profile:list`, `profile:rename`, `profile:delete`, `profile:import`, `profile:export` | options (and the popup for `profile:list`) | service worker, `storage/profiles.ts` | storage only |
| `profile:save` | popup | service worker. Reads the active tab's origin and that site's blur records. | storage only |
| `profile:apply` | popup | service worker, `applyProfile.ts`. Replaces the site's blurs, then scans. | active tab, top frame |
| `profile:cycle` | popup. The `cycle-profile` shortcut calls the same code path directly. | service worker, `applyProfile.ts` | active tab, top frame |
| `blur:add` | popup (**Blur selected text**). The `blur-selection` shortcut and the **Blur selection** context menu call the same path directly. | service worker, then `sendToTab` with `frameId: 0` | active tab, top frame |
| `blur:pick` | popup (**Blur an element**, **Blur a region**). The **Blur an element** context menu item calls the same path directly. | service worker, then `sendToTab` with `frameId: 0` | active tab, top frame |
| `blur:remove` | Handled by the router and the content script. No shipped UI sends it. | service worker, then broadcast | every frame of the active tab |
| `blur:clear` | popup (**Remove all blur on this page**) | service worker, then broadcast | every frame of the active tab. Only the top frame writes saved site state. |
| `scan:run` | popup (**Run scan now**) | service worker, then `tabs.sendMessage` with `frameId: 0` | active tab, top frame. The scan result comes from the top frame. |
| `share:started`, `share:ended` | content script bridge (`share/bridge.ts`) | service worker sets or clears the LIVE badge on `sender.tab`; the bridge reasserts `share:started` every 15 seconds during an active share | the sending tab |
| `toolbar:show` | popup (**Open toolbar**), the `open-toolbar` shortcut, and the **Open toolbar** context menu item | service worker, then `sendToTab` with `frameId: 0` | active tab, top frame |
| `blur:stats` | content script, after rendered-blur changes and on a 15-second heartbeat | service worker, `frameCounts.ts` sums per-frame counts and updates the count badge | storage only |

`toolbar:show` and `blur:stats` never touch storage. The toolbar's open state lives only in the top-frame content script. Frame counts live in service-worker memory and are rebuilt from live frames' 15-second heartbeats after a worker restart.

Popup and options requests have no `sender.tab`. Requests that come from a tab have one.

`blur:remove` and `blur:clear` are broadcast to every frame. The first response is used, and the clear and remove responses carry no data. A selection or element inside a cross-origin iframe is therefore not reached by `blur:add` or `blur:pick`, which target the top frame only.

Before `blur:add`, `blur:pick`, `blur:remove`, and `blur:clear` are sent, the service worker calls `ensureContent` on the top frame. That sends `scan:run` with `frameId: 0` and injects `content.js` if the tab has no receiver. As a result, each of those actions also runs a scan on the top frame.

## Content script registration

Content scripts are registered in two ways. The choice depends on whether the optional host permissions are granted.

- **Host permissions granted.** `registration.ts` registers two scripts, and they persist across sessions:
  - `fbc-content` runs `content.js` in the isolated world at `document_start` in all frames.
  - `fbc-share-main` runs `share-main.js` in the MAIN world at `document_start` in all frames.

  The registration runs on install, on startup, and when permissions are added or removed. When the permission is removed, the scripts are unregistered.
- **Host permissions not granted.** The extension injects `content.js` into the active tab's top frame only, on demand. Injection happens when a manual action runs under `activeTab`. The MAIN-world share hook is not injected in this case, so share detection does not run on pages without site access.

## Scan and blur flow

1. The engine reads the site's blur records from `site:<origin>`.
2. Element records are re-applied by selector, and only if the text fingerprint still matches. Text records are re-applied by searching for the stored text. Region records are drawn in an overlay.
3. Password inputs are blurred with a CSS filter. Their values are not read.
4. If auto-detect is on for the site, the engine walks the text nodes. It skips `script`, `style`, `noscript`, `textarea`, `input`, `select`, `option`, `svg`, contenteditable regions, and its own spans. It runs the detectors on each node and wraps matches in `span` elements with `data-fbc` attributes.
5. Added nodes are re-scanned in the same microtask that receives the mutation, in time-budgeted slices (50 ms), for single-page apps. Nodes queued while a scan is running are drained once it finishes.
6. The engine returns `{ applied, skipped }`. The popup reports this as the scan result.

The product code is verified by unit tests in `tests/`, by the Playwright suite in `tests/e2e/`, and by `npm run check`. See the README for the commands.
