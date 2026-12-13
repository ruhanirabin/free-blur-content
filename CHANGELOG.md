# Changelog

Every change a user would notice is listed in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Version numbers follow [Semantic Versioning](https://semver.org/). Read [docs/versioning.md](docs/versioning.md) to see how each section maps to a version number.

## [Unreleased]

## [0.9.1] - 2026-12-13

### Fixed

- Stripe keys are now blurred when the part after `sk_live_` or `sk_test_` is 16 or more characters. The previous 24-character floor skipped shorter sample and truncated keys.

## [0.9.0] - 2026-12-13

### Added

- A license number detector. It catches driver's license values such as `QX-7319-4402`, and number values that follow a license label. It is on by default.
- Auto-detect now blurs a whole text field or text area when its current value contains a detected entity. The value is not changed, the blur clears when the value no longer matches, and each affected field counts as one active blur. Password fields stay always blurred and their values are never read.

### Fixed

- Automatic detection now blurs every Social Security number in dashed form, including sample and test numbers such as `999-54-3210`, `000-12-3456`, and `666-12-3456`. The digits were previously checked against Social Security Administration validity rules, so those values were skipped.
- Postal address detection now blurs the value after a label such as `Billing address:`. This catches international formats without a street suffix, such as `5-2-1 Ginza, Chuo-ku, Tokyo`. Only the address value is blurred.
- Date-of-birth detection now recognizes `Born` without `on`, day-first dates such as `3 March 1991`, and day-first dates that sit alone in their own field, such as the value next to a `Born` label. Dates in ordinary sentences are still skipped.

## [0.8.1] - 2026-12-13

### Fixed

- The donation link in the popup and options page now opens a Stripe payment page. It replaces the placeholder address, and a missing quote in the constant that broke the build is fixed.

## [0.8.0] - 2026-12-13

### Added

- A heart icon in the popup header that opens the donation link, next to the options gear.
- A confirmation toast on the options page. It appears at the bottom of the viewport, so a save is visible without scrolling.
- The floating toolbar has a new design with an icon per action and a hover tooltip that names each action and its keyboard shortcut.

### Changed

- The popup and options pages have a refreshed visual design: the extension icon in the header, icons on sections and buttons, clearer spacing, and coordinated light and dark themes.

## [0.7.0] - 2026-12-13

### Fixed

- Sensitive text no longer flashes on screen before it is blurred. The page is hidden with a lightweight cloak the moment the content script runs at `document_start`, and the cloak lifts as soon as the initial scan and blur are in place. The cloak is bounded: it is released for excluded or disabled sites right away, and a 3-second fail-safe removes it even if anything goes wrong. Layout is preserved while cloaked (opacity, not layout changes).
- Text added to the page after load (for example in single-page apps) is now blurred in the same task that observes it, instead of after a 250 ms delay, and large batches are processed in 50 ms slices so the page stays responsive.

## [0.6.0] - 2026-12-13

### Added

- A Firefox build of Free Blur Content. Firefox users can load it from `about:debugging` as a temporary add-on until it is listed on addons.mozilla.org. Chrome users are not affected.

### Fixed

- Granting site access from the popup now works in Firefox. Firefox only allows the permission prompt inside a user gesture, so the prompt no longer waits on an earlier check.

## [0.5.0] - 2026-12-13

### Added

- An **IP addresses** detector. Matches IPv4 addresses with valid octets (0-255, no leading zeros) and IPv6 addresses in full or `::` form, including embedded-IPv4 forms. MAC addresses and clock times are skipped. Off by default.
- A **Domain names** detector. It matches domains such as `example.com` and `mail.example.co.uk`, including the domain part of an email address when the Email category is off. Off by default, because it is a heuristic. When both Email and Domain are on, the email match wins for addresses, and standalone domains are still blurred.
- A **Keywords** category. Add your own words or phrases in the options page (one per line) and they are blurred case-insensitively on whole-word boundaries. Off by default.
- The popup header now shows the installed version and an **Options** button that opens the options page.

### Changed

- Auto-detect is now off by default. Turn it on in the options page, or per site in the popup.
- Turning detector categories, keywords, style, or strength on or off now updates open pages on the next scan instead of waiting for a reload, and changing settings now rescans pages with auto-detect on.
- The popup's share-detection switch now explains that it covers only shares the page starts itself, that the page cannot see shares from your operating system, and that nothing is recorded or uploaded.

## [0.4.0] - 2026-12-12

### Added

- A floating blur toolbar. It stays hidden until you open it from the popup, the right-click menu, or `Alt+Shift+T`. It shows how many blurs are active, and it can blur an element, a region, or your selection, run a scan, apply the next profile, or remove all blur.
- Edit mode while the toolbar is open. Every blur gets an outline, and clicking an outline removes that blur.
- A "Show the toolbar automatically" option. It is off by default, and when it is on the bar appears only in the top-level page, never inside embedded frames.
- A live blur count on the extension icon. It sums the active blurs across the frames of a tab and shows `9+` above nine. During a screen share the red `LIVE` badge still wins.
- An Excluded sites list in the options page and an "Exclude this site" switch in the popup. Excluded hosts match exactly, so `example.com` and `www.example.com` are separate entries.
- An extension icon: a text field with its right half blurred. It shows in the toolbar, on the extensions page, and in the Chrome Web Store listing.
- Tagged releases. Each `vX.Y.Z` tag publishes a GitHub Release with release notes taken from that version's changelog section and an installable ZIP built only from `dist/`.

### Changed

- The screen-share `LIVE` badge now hands the badge back to the blur count when the share ends, and badge flashes no longer replace `LIVE` during a share.
- Blur counts now update when blurs change instead of running a full-page count on a short timer.
- Excluding a site that is already open hides its blur effects and stops detection and share cover immediately. Saved blur records are kept, so the blurs return if you remove the exclusion.
- The popup gains **Open toolbar** and the per-site exclusion switch. The options page gains the automatic toolbar switch and the excluded sites editor.

### Fixed

- Closing the toolbar with X now cancels an active element or region pick, and the picker overlay no longer covers the X button.
- **Remove all** now clears blurs in every frame of the tab, not only the top frame, and the auto-detect toggle reflects that scanning is paused until you turn it back on.
- The blur count drops a frame as soon as it unloads, and it recovers after a service-worker restart instead of staying stale.
- Removing the last excluded host now clears the registered content-script exclusions, and a settings read failure no longer registers scripts without the exclusion list.
- The edit outline updates in one pass, so large pages no longer trigger repeated layout work while the toolbar is open.

### Security

- Toolbar and edit-outline actions now require trusted clicks, so a page script cannot clear saved blurs through the open shadow root.

## [0.1.0] - 2026-12-12

### Added

- Automatic detection of 13 kinds of private text: email addresses, payment cards, IBANs, US Social Security numbers, phone numbers, API keys, login tokens, private keys, database connection strings, and crypto addresses. Money, dates of birth, and postal addresses are available but off by default.
- Password fields are always blurred. Their values are never read.
- Manual blur for selected text, one element, or a rectangular region, plus a remove-all button for the current page.
- A screen-share helper. It covers the page while the first scan runs, and it shows a LIVE badge while a share is running.
- Saved profiles for each site. You can save, apply, rename, delete, import, and export them as JSON. Press `Alt+Shift+P` to apply the next profile.
- An options page with global defaults, category switches, profile management, and an optional donation link.
- Continuous integration for lint, typecheck, unit tests, build, the network audit, and the end-to-end tests.

[Unreleased]: https://github.com/ruhanirabin/free-blur-content/compare/v0.9.1...HEAD
[0.9.1]: https://github.com/ruhanirabin/free-blur-content/compare/v0.9.0...v0.9.1
[0.9.0]: https://github.com/ruhanirabin/free-blur-content/compare/v0.8.1...v0.9.0
[0.8.1]: https://github.com/ruhanirabin/free-blur-content/compare/v0.8.0...v0.8.1
[0.8.0]: https://github.com/ruhanirabin/free-blur-content/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/ruhanirabin/free-blur-content/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/ruhanirabin/free-blur-content/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/ruhanirabin/free-blur-content/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/ruhanirabin/free-blur-content/compare/v0.1.0...v0.4.0
[0.1.0]: https://github.com/ruhanirabin/free-blur-content/releases/tag/v0.1.0
