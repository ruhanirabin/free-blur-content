# Privacy

Free Blur Content works entirely inside your browser. Your data stays in your browser. The developer does not collect any information about you.

## The short version

- The extension has no network code. It does not send requests to any server, and it does not load code from the internet.
- It has no telemetry, analytics, or crash reporting.
- It keeps everything in `chrome.storage.local`, on your device. It never uses `chrome.storage.sync`, which syncs data through Google.
- The donation link is the only external link. It opens a page only when you click it.

## Data the extension reads

To do its job, the extension reads some text from the pages where it runs:

- **Page text.** Auto-detect reads the text on the page, in your browser's memory, and checks it against the patterns. It also checks text inside frames from other websites, when you have turned on access for all sites. Matches are wrapped in a `span` element so they can be blurred. Matches are not written to storage.
- **Text fields and text areas.** While auto-detect is on, the extension reads the current value of text, email, phone, URL, search, and text-area fields in memory. If the value contains a match, the whole field is blurred. The value is not changed and is not written to storage.
- **Selected text.** Blur selection reads the text you select in the top frame. If you blur it, the text is stored (see below).
- **Password fields.** Password boxes are always blurred. The extension never reads what you typed in them.
- **Screen-share events.** The extension sees that a page started a screen share and that the share ended. It does not capture, read, or record the shared screen.
- **Your settings and profile actions.** Your switches, style, strength, the excluded hostnames you enter, the keywords you enter, and the profiles you save, rename, export, or import.

## What is stored, and where

The extension stores everything in `chrome.storage.local`, which is part of your browser profile on your device.

| Key | What it holds |
| --- | --- |
| `settings` | Global defaults. Covers auto-detect, share detection, the cover during a share, style, strength, the category switches, the list of keywords you enter, the excluded hostnames you chose, and whether the floating toolbar opens on every page. |
| `site:<origin>` | Blur records for each site, and any per-site choices for auto-detect and share detection. |
| `profiles` | Your saved profiles, the data format version, and the ID of the profile you applied last. |

Each blur record takes one of three forms.

- **Element blur.** Stores a path to the element, such as `html>body:nth-of-type(1)>div:nth-of-type(2)`. It also stores a short fingerprint of the element's text. The fingerprint is a 32-bit FNV-1a hash of the first 200 characters, after spaces are collapsed. The text itself is not stored. The hash is not a secret, and a short piece of text can be guessed from it. Treat these records as low sensitivity.
- **Text blur.** Stores the exact text you chose to blur. The extension needs it to find the text again later. Matches found by auto-detect are not stored. Only text you blur by hand is stored.
- **Region blur.** Stores a rectangle in page coordinates: `x`, `y`, `width`, and `height`.

A profile stores the same records as the blurs it was saved from. When you export a profile, the content is written to a JSON file on your device. Anyone who has that file can read the exact text of every text blur in it. Store exports with the same care you give the original text.

Removing the extension deletes this data, as Chrome does for all extension storage.

## What is never sent

- Page text, matches, selections, and blur records.
- Settings, profiles, and exported files.
- Usage data, device identifiers, and error reports.
- Anything from a screen share.

The extension has no server. The source code has no code that sends data to one.

## Permissions

| Permission | Why it is needed |
| --- | --- |
| `storage` | Saves your settings, blurs, profiles, and per-site choices on your device. |
| `activeTab` | Lets manual actions work on the tab you are using, after you click, press a shortcut, or use the right-click menu. This works without access to all sites. |
| `scripting` | Loads the content script into a page when needed. Registers it for auto-detect and share detection after you grant access to all sites. |
| `contextMenus` | Adds **Blur selection**, **Blur an element**, and **Open toolbar** to the right-click menu. |
| `commands` | Registers the keyboard shortcuts `Alt+Shift+B`, `Alt+Shift+P`, and `Alt+Shift+T`. |
| Optional: `http://*/*` and `https://*/*` | Lets auto-detect and share detection run on any http or https page. Chrome asks for this only when you turn it on. |

The manifest does not request `<all_urls>` or `host_permissions`.

## Access to all sites is optional

Auto-detect and share detection on every site need the optional permissions `http://*/*` and `https://*/*`. The popup requests them only when you choose **Allow auto-detect on all sites** in the popup. Chrome then shows a warning that the extension can read and change data on all sites. You can remove the access at any time with **Remove site access**.

Without that access, the extension still works. Each manual action gives temporary access to the tab you act on.

## How to check these claims

1. Read the code. The manifest is `manifest.json`. The sources are in `src/`, `popup/`, and `options/`.
2. Run the network audit:

   ```sh
   npm ci
   npm run build
   npm run audit:network
   ```

   The audit scans the source and the built files in `dist/` for network APIs, `chrome.storage.sync`, remote URLs, and forbidden manifest keys. It also checks that the permissions match the table above. It fails if it finds a problem.

3. Open `chrome://extensions` (Chrome) or `about:debugging` → **This Firefox** (Firefox), find Free Blur Content, and open its details. The permissions listed should match the table above. The optional site access appears only after you grant it.
4. Compare the storage keys in this file with the constants in `src/shared/constants.ts` and the modules in `src/storage/`.

## Changes to this statement

This statement describes the current release. If the way the extension handles data changes, this file changes too, and the change is recorded in [CHANGELOG.md](CHANGELOG.md).
