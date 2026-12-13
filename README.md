# Free Blur Content

Free Blur Content is a free, open-source Chrome extension, with a Firefox build. It hides private text on web pages, such as email addresses, card numbers, and API keys, so you can share your screen without showing it.

It runs entirely in your browser. It does not send data anywhere. It has no paid version and needs no account.

License: AGPL-3.0-or-later

## The problem it solves

You are on a video call, and you share your screen. The page you show includes a customer's email address, a test card number, or an API key in a settings page. Anyone on the call can read it.

Free Blur Content looks for that kind of text and blurs it on your screen. The blur only changes what you see. The page itself stays the same, and one click removes the blur.

## How it works

1. You open a page.
2. The extension reads the text that is on the page, inside your browser.
3. It checks each piece of text against a set of patterns. For example, a pattern for email addresses looks for a name, an `@` sign, and a domain.
4. Text that matches is blurred on screen.
5. If you turn on the screen-share helper, the page is covered by a short cover while the first check runs. The cover then lifts, and the blur stays on.

No step leaves your computer. The matching runs in your browser's memory.

## Features

### Automatic detection

The extension has 17 detectors. Each detector knows one kind of private text. Most are on by default. A few are off by default, because they match too much normal text. Auto-detect itself is off by default, so nothing is blurred automatically until you turn it on in the options page or per site in the popup.

| What it finds | Example shape | How it is checked |
| --- | --- | --- |
| Email addresses | `name@example.com` | Looks for a local part, an `@` sign, and a domain. |
| Card numbers | `4111 1111 1111 1111` | Must pass the Luhn checksum, which catches most typing mistakes, and must start with a known card brand prefix. |
| IBANs (bank account numbers) | `GB82 WEST 1234 5698 7654 32` | Must have the right length for its country and pass the mod-97 check. |
| US Social Security numbers | `123-45-6789` | Only the dashed form. The digits are not validated, so sample numbers such as `999-54-3210` are caught too. |
| Driver's license numbers | `QX-7319-4402`, `Licence: AB12-3456` | Matches the grouped letter-and-digit shape, or a value after a license label. |
| Phone numbers | `+1 415 555 0100` | Must contain at least 10 digits. Dates, IP addresses, and version numbers are skipped. |
| API keys | Keys that start with `AKIA` (AWS), `ghp_` (GitHub), `sk_live_` (Stripe), `AIza` (Google), or `xox` (Slack) | Must have the right prefix and length. |
| Login tokens (JWT) | Three groups of letters and digits joined by dots | The first group must decode to a header with an `alg` field. |
| Private keys | A block that starts with `-----BEGIN ... PRIVATE KEY-----` | The whole block is blurred. |
| Database connection strings | `postgres://user:password@host` | Must include a password. |
| Crypto addresses | Bitcoin and Ethereum addresses | Bitcoin addresses must pass their checksum. Ethereum addresses are `0x` followed by 40 hex characters. |
| Money, dates of birth, and postal addresses | `$1,250.00`, `DOB: 1990-04-12`, `123 Main Street` | Off by default. These checks are rough and match a lot of normal text. Addresses also match a value after a label such as `Billing address:`, which catches international formats like `5-2-1 Ginza, Chuo-ku, Tokyo`. Dates of birth also match `Born` and day-first dates such as `3 March 1991` in their own field. |
| Domain names | `example.com`, `mail.example.co.uk` | Off by default. Matches domain names, including the domain part of an email when the Email category is off. If both are on, the email match wins and the domain inside it is covered by the email blur. |
| IP addresses | `192.168.0.1`, `2606:4700:3032::ac43:ba03` | Off by default. IPv4 addresses with valid octets (0-255, no leading zeros), and IPv6 addresses in full or `::` form. MAC addresses and clock times are skipped. |
| Keywords | Words and phrases you add in the options page | Off by default. Case-insensitive whole-word match against your list. |

### What auto blur can catch

These are the shapes the detectors were written to catch. Matches are highlighted; everything around them stays visible. A match that only partly looks right is skipped, so `4.111E+15` is not a card number and `192.168.0.1.5` is not an IP address.

Auto-detect also blurs a whole text field or text area when its current value contains a match. It reads the value in memory to check it, never changes the value, and removes the blur when the value no longer matches. Password fields are always blurred and their values are never read.

```text
Email        Reach alex.ruiz@example.org before 5pm.
Card         4111 1111 1111 1111, 5555 5555 5555 4444, or 3782 822463 10005.
IBAN         GB82 WEST 1234 5698 7654 32 and DE89 3704 0044 0532 0130 00.
SSN          123-45-6789 or 999-54-3210.
License      Licence QX-7319-4402, or Driver's License No: D12345678.
Phone        +1 415 555 0100, (555) 123-4567, or 555-123-4567.
API keys     AKIAIOSFODNN7EXAMPLE, ghp_16C7e42F292c6912E7710c838347Ae178B4a,
             sk_live_7Q2mNv8Kp4Rt6Xy0Za, AIzaSyD-9tSrke72PouQMnMX-a7eZSW0jkFMBWY,
             xoxb-123456789012-1234567890123-AbCdEfGhIjKlMnOpQrStUvWx.
JWT          eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U
Private key  -----BEGIN RSA PRIVATE KEY----- ... -----END RSA PRIVATE KEY-----
DB           postgres://admin:s3cret@db.internal:5432/app
Crypto       bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq and
             0x71C7656EC7ab88b098defB751B7401B5f6d8976F
Money        Invoice total: $1,250.00 (off by default).
DOB          DOB: 1990-04-12 or Born 3 March 1991 (off by default).
Address      123 Main Street, Springfield (off by default).
Domain       That endpoint is log-upload-os.hoyoverse.com
             and the docs live at mail.example.co.uk (off by default).
IP           Gateway 192.168.100.200, DNS 2606:4700:3032::ac43:ba03,
             link-local fe80::1 (off by default).
Keywords     Any words or phrases you add in the options page, such as
             "project falcon" or "internal hostname" (off by default).
```

Password boxes are always blurred, even when every category is off.

Every detector follows two rules.

- A match inside a longer string is ignored. For example, a long number inside a URL is not treated as a card number unless it is a valid card number on its own.
- Each category can be turned on or off in the options page.

### Password fields are always blurred

Any password input is blurred, even if you turn off every other category. The extension never reads the value you typed. It only blurs the box.

### Manual blur

Use these when the automatic check misses something, or when you want to hide something that is not on the list.

- **Blur selected text.** Select some text, then press `Alt+Shift+B`, or right-click and choose **Blur selection**.
- **Blur an element.** Right-click the page, choose **Blur an element**, move the pointer over the item you want, and click. Press Escape to cancel.
- **Blur a region.** Open the popup and choose **Blur a region**. Drag a box over the area you want to hide.
- **Remove all blur.** Open the popup and choose **Remove all blur on this page**. See [Remove all blur](#remove-all-blur) below.

### Floating toolbar

The toolbar is a small bar at the bottom of the page. It stays hidden until you open it, so it never shows up uninvited. Open it in one of three ways:

- Choose **Open toolbar** in the popup.
- Right-click the page and choose **Open toolbar**.
- Press `Alt+Shift+T`.

While it is open, the toolbar outlines every blur so you can see what is hidden. Click an outline to remove that blur. A blur you saved stays removed. Auto-detected text comes back on the next scan, so use **Remove all** if you want it gone and scanning paused. The bar shows how many blurs are active, and it has icon buttons for auto-detect, blurring an element, a region, or your selection, running a scan, applying the next profile, and removing all blur. Hover or focus a button to see a tooltip that names the action, plus its keyboard shortcut where one exists.

The X button cancels an active element or region pick, leaves edit mode, and hides the bar. It does not remove any blur. The blurs stay exactly as they were. Nothing about the toolbar's open or closed state is saved, so a reload starts hidden again. If you want one toolbar on every tab, turn on **Show the toolbar automatically on every page** in the options page. It appears in the top-level page, not in embedded frames.

The toolbar icon also shows how many blurs are active on the page. During a screen share the red `LIVE` badge takes priority, and the count comes back when the share ends.

### Screen-share helper

Many web apps start a screen share by calling a browser function named `getDisplayMedia`. When a page calls it, the extension knows a share is starting.

When that happens, the extension does the following:

1. Shows a short cover over the page, so nothing is visible while the scan runs.
2. Scans the page and blurs the matches.
3. Removes the cover after the scan. The cover also lifts on its own after 3 seconds, even if the scan is slow.
4. Shows a red `LIVE` badge on the toolbar icon while the share runs.
5. Clears the badge when the share ends, when the tab closes, or when the tab moves to another address.

The helper only sees shares that start inside the page. It cannot see a share you start from your operating system, or a share of another tab. See [Limitations](#limitations).

The helper does not change the result of the share. If you cancel the share prompt, the page gets the same "permission denied" error it would get without the extension.

### Profiles

A profile is a saved set of blurs for one site. Use one when you show the same pages often, such as a dashboard you demo every week.

- **Save.** Choose **Save current blurs** in the popup and give the profile a name. The profile belongs to the site you are on.
- **Apply.** Choose a profile and apply it. This replaces the site's current blurs with the profile's blurs.
- **Cycle.** Press `Alt+Shift+P` to apply the next profile for this site.
- **Manage.** In the options page, rename, delete, export, or import profiles. Exports are JSON files.

Some blurs refer to a specific element on the page. If the page has changed, the extension checks whether the element is still the same. If it is not, the blur is skipped. After an apply, the popup tells you how many blurs were applied and how many were skipped.

### Settings

Settings come in two levels:

- **Global defaults.** Turn auto-detect, share detection, and the cover on or off. Choose the blur style (`blur`, `redact`, or `transparent`) and the strength (1 to 10). Turn each category on or off. Choose whether the floating toolbar opens by itself on every page.
- **Per site.** In the popup, you can turn auto-detect and share detection on or off for the current site, and exclude the site entirely. A per-site setting overrides the global default.

### Excluded sites

Some sites should never be touched. Add a host to the excluded sites list in the options page, or flip **Exclude this site** in the popup. On an excluded host the extension runs nothing: no detection, no share cover, no toolbar, and no badge. Matching is exact, so `example.com` and `www.example.com` are separate entries. Excluding a site in an already-running tab immediately hides its blur effects without deleting saved blur records. If a page loaded while it was excluded, reload that page after removing the exclusion to start the extension there.

## Install a release

Every tagged release is published with two installable ZIPs. Download the newest ones from the [releases page](https://github.com/ruhanirabin/free-blur-content/releases/latest). Each ZIP contains the built extension only, with `manifest.json` at its root. It has no source files, no `.git`, and no `.kilo` directory.

- `free-blur-content-X.Y.Z.zip` is the Chrome build. Unzip it, then load it with **Load unpacked** on `chrome://extensions`, as described in [Install from source](#install-from-source).
- `free-blur-content-firefox-X.Y.Z.zip` is the Firefox build. Unzip it, then load its `manifest.json` in Firefox as described in [Firefox](#firefox).

To build the same ZIPs yourself, run `npm run check`. Or run `npm run build`, `npm run build:firefox`, and then `npm run package`. The results are `release/free-blur-content-X.Y.Z.zip` and `release/free-blur-content-firefox-X.Y.Z.zip`.

## Install from source

You need Node.js 24 or later, npm, and a Chromium-based browser such as Chrome, Brave, or Edge. The extension needs Chrome 110 or later. The end-to-end tests have run on Chrome for Testing and Brave. Edge has not been tested.

```sh
npm ci
npm run build
```

Then load the extension into Chrome:

1. Open `chrome://extensions`.
2. Turn on **Developer mode** in the top right corner.
3. Choose **Load unpacked** and select the `dist/` folder inside this project.

The `dist/` folder is created by the build. It is not stored in Git. After each rebuild, click the reload icon for the extension on `chrome://extensions`.

### Firefox

The Firefox build is the same code with a Firefox manifest. Run `npm run build:firefox` to write it to `dist-firefox/`. Until the add-on is listed on addons.mozilla.org, load it as a temporary add-on: open `about:debugging`, choose **This Firefox**, choose **Load Temporary Add-on**, and select `manifest.json` in `dist-firefox/`. Firefox removes temporary add-ons when it restarts, so load it again after a restart. The Firefox build needs Firefox 140 or later.

## Using the extension

### Popup

Click the toolbar icon to open the popup. It has these parts:

- The header shows the installed version, a heart icon that opens the donation link, and a gear icon that opens the options page.
- **Open toolbar.** Opens the floating toolbar on the current page.
- **Site access.** Grants permission for auto-detect and share detection on all sites. This is optional. See [Permissions](#permissions).
- **This site.** Turns auto-detect and share detection on or off for the current site, and excludes the site entirely.
- **Blur style.** Sets the style and strength for new blurs.
- **Actions.** Blurs the selection, an element, or a region, runs a scan now, or removes all blur on the page.
- **Profiles.** Applies a profile, saves the current blurs, or applies the next profile.

### Options

Open the options page from the **Options** button in the popup, or from the extension's entry on `chrome://extensions`. It has:

- Global defaults, the category switches (including Domain names, IP addresses, and Keywords), and the **Show the toolbar automatically** switch. Auto-detect is off by default; turn it on here or per site.
- A keywords list, one word or phrase per line. Enable the Keywords category to blur them. Matching is case-insensitive and whole-word.
- The excluded sites list, one host per line.
- The installed version, shown in the header.
- A toast at the bottom of the viewport confirms each save, so it is visible without scrolling.
- The profile list, with rename, export, delete, and import.
- A reference for the keyboard shortcuts.
- A support link.

### Keyboard shortcuts

- `Alt+Shift+B` blurs the current selection.
- `Alt+Shift+P` applies the next profile for the current site.
- `Alt+Shift+T` opens the floating toolbar.

To change them, open `chrome://extensions/shortcuts`.

### Remove all blur

Choose **Remove all blur on this page** to do three things:

1. Remove the blurs on the current page.
2. Delete the saved blurs for the current site.
3. Pause auto-detect on this page until you reload it.

Step 3 stops the extension from blurring the same text again right away. Reload the page to turn auto-detect back on.

Only the top frame of a page deletes saved blurs. An embedded frame, such as an ad or a third-party widget, removes its own blurs on screen but keeps its saved blurs.

## Limitations

Read these before you rely on the extension in a meeting.

- **Screen shares are only detected inside the page.** The helper sees `getDisplayMedia`. Chrome does not tell extensions about shares of your whole screen, a window, or another tab. Those shares start outside the page.
- **Detection is a best guess.** Patterns can miss real secrets. They can also blur normal text. If that happens, turn off the category or use **Remove all blur**.
- **Shadow DOM is not scanned.** Text inside a shadow root, which some web components use, is not checked. You can blur such text by hand.
- **Text that spans several nodes is not matched.** If one piece of a value is in one HTML element and the rest is in another, the extension may miss it.
- **Editable areas are skipped.** Text inside `contenteditable` regions, such as rich text editors, is not scanned. This avoids changing text while you type.
- **Cross-origin iframes check themselves.** Each frame scans its own content. If an iframe starts a share, the top page is not covered.
- **Saved blurs are per site.** A text blur you save applies to every page of that site, not only to the tab where you made it.
- **The floating toolbar can be pushed out of place.** A page with an unusual fixed or transformed layout can move it. Hiding it with X always works.
- **A page loaded while excluded needs a reload after unexcluding.** No content script runs on that page while it is excluded.

## Privacy

There is no network code, telemetry, analytics, or crash reporting. Settings and blurs are kept in `chrome.storage.local`, which stays on your device. The only external link is the donation link, which opens only when you click it.

The full statement, with a list of every stored key, is in [PRIVACY.md](PRIVACY.md).

## Permissions

| Permission | What it does for you |
| --- | --- |
| `storage` | Saves your settings, blurs, and profiles on your device. |
| `activeTab` | Lets the extension act on the tab you are using when you click, press a shortcut, or use the menu. Manual actions work this way without any site access. |
| `scripting` | Loads the content script into a page when needed. Also registers it for auto-detect once you grant site access. |
| `contextMenus` | Adds **Blur selection**, **Blur an element**, and **Open toolbar** to the right-click menu. |
| `commands` | Registers the three keyboard shortcuts. |
| Optional: `http://*/*` and `https://*/*` | Lets auto-detect and share detection run on every http or https page. Chrome asks for this only when you choose **Allow auto-detect on all sites**, and it shows an "all sites" warning at that point. |

The manifest does not request `<all_urls>` or `host_permissions`.

## Development

Contributors and AI coding agents should read [CONTRIBUTING.md](CONTRIBUTING.md) and [AGENTS.md](AGENTS.md) first. The main commands are:

| Command | What it does |
| --- | --- |
| `npm run build` | Builds the Chrome extension into `dist/`. |
| `npm run build:firefox` | Builds the Firefox extension into `dist-firefox/`. |
| `npm run package` | Writes the Chrome and Firefox ZIPs to `release/`. Needs both builds. |
| `npm test` | Runs the unit tests. |
| `npm run lint` | Runs ESLint. |
| `npm run typecheck` | Runs the TypeScript compiler without writing files. |
| `npm run audit:network` | Checks for network code and forbidden permissions. Needs `dist/`. |
| `npm run check:version` | Confirms that the version matches in `package.json`, `package-lock.json`, `manifest.json`, and `CHANGELOG.md`. |
| `npm run release -- <level>` | Publishes a release. The level is `major`, `minor`, `patch`, or an exact version. Add `--dry-run` to preview. See [docs/versioning.md](docs/versioning.md). |
| `npm run check` | Runs lint, typecheck, unit tests, the version check, both builds, packaging of both ZIPs, and the network audit. |
| `npm run test:e2e` | Runs the end-to-end tests in a real Chromium. Needs `dist/`. |

For the end-to-end tests, install Playwright's Chromium, then run:

```sh
npx playwright install --with-deps chromium
npm run build
npm run test:e2e
```

If the Playwright browser does not start on your system, point the tests at another Chromium-based browser:

```sh
FBC_BROWSER_PATH=/path/to/chrome npm run test:e2e
```

The package layout and the message flow between the parts are in [docs/architecture.md](docs/architecture.md). The version rules and the release steps are in [docs/versioning.md](docs/versioning.md).

## Manual checks

Automated tests cannot cover these. Check them by hand before each release:

- The Chrome permission prompt for site access.
- The popup buttons.
- The floating toolbar: show it, remove one outline, and close it with X. The blurs must stay.
- The `Alt+Shift+P` and `Alt+Shift+T` shortcuts.
- Google Meet and an admin dashboard.
- The permission list on `chrome://extensions`.

## Donate

Free Blur Content is free. If it helps you, you can support the project through the donation link on the options page, or the heart icon in the popup header. The link opens only when you click it, in a new tab.

The address comes from the `DONATION_URL` constant in `src/shared/constants.ts`. It points at a Stripe payment link.

## License

Free Blur Content is licensed under the GNU Affero General Public License, version 3 or later (AGPL-3.0-or-later). See [LICENSE](LICENSE) for the full text. If you run a modified version as a service for other people, the AGPL requires you to offer them your source code.
