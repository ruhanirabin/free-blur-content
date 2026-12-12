# Changelog

Every change a user would notice is listed in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Version numbers follow [Semantic Versioning](https://semver.org/). Read [docs/versioning.md](docs/versioning.md) to see how each section maps to a version number.

## [Unreleased]

## [0.1.0] - 2026-12-12

### Added

- Automatic detection of 13 kinds of private text: email addresses, payment cards, IBANs, US Social Security numbers, phone numbers, API keys, login tokens, private keys, database connection strings, and crypto addresses. Money, dates of birth, and postal addresses are available but off by default.
- Password fields are always blurred. Their values are never read.
- Manual blur for selected text, one element, or a rectangular region, plus a remove-all button for the current page.
- A screen-share helper. It covers the page while the first scan runs, and it shows a LIVE badge while a share is running.
- Saved profiles for each site. You can save, apply, rename, delete, import, and export them as JSON. Press `Alt+Shift+P` to apply the next profile.
- An options page with global defaults, category switches, profile management, and an optional donation link.
- Continuous integration for lint, typecheck, unit tests, build, the network audit, and the end-to-end tests.

[Unreleased]: https://github.com/ruhanirabin/free-blur-content/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/ruhanirabin/free-blur-content/releases/tag/v0.1.0
