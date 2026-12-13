# Chrome Web Store listing notes

These notes are for the store listing and the developer dashboard. Every statement here matches the code in the current release. The release history is in [CHANGELOG.md](../CHANGELOG.md). Do not add features to the listing that the code does not have.

## Single purpose

Blur sensitive or selected content on web pages in the user's browser, on demand or automatically, including when a screen share starts in the page.

## Short description

Free, open-source tool that blurs sensitive text, such as emails, card numbers, and API keys, on web pages.

Length: 107 characters. The store limit is 132.

## Long description

Free Blur Content blurs sensitive text on the web pages you open. It is free, has no account, and is open source under AGPL-3.0-or-later.

Detection runs in your browser:

- Email addresses, payment card numbers (Luhn check and brand prefix), IBANs (mod-97 check), US Social Security numbers in dashed form, and phone numbers.
- API keys by prefix (AWS, GitHub, Stripe, Google, Slack), JSON Web Tokens, PEM private keys, and database connection strings with credentials.
- Bitcoin and Ethereum addresses.
- Optional detectors for amounts of money, dates of birth, postal addresses, bare domain names, and IPv4 and IPv6 addresses. These are off by default and are heuristic.
- Your own keywords list. Add words or phrases in the options page; matching is case-insensitive and whole-word. Off until you add keywords and enable the Keywords category.

Password fields are always blurred. The extension does not read their values.

You can also blur selected text, a single element, or a region of the page by hand. Remove all blur on the current page at any time.

When a page starts a screen share in the browser, the extension can blur the page first. It detects only shares started by the page itself. It cannot detect shares of a window, a screen, or another tab that the page did not start.

Save the blurs for a site as a profile, then apply it again later or switch between profiles with a keyboard shortcut.

Detection is heuristic. Some matches are false positives, and some sensitive text is missed. Turn off categories you do not need.

Nothing you browse is sent anywhere. The extension has no telemetry, no analytics, and no network requests. Settings and blurs are stored in your browser.

Source code: the project repository, linked from the store listing.

## Permission justifications

Enter these in the dashboard's permission justification fields.

- **storage.** Saves settings, the blurs for each site, and profiles in local extension storage. Nothing is stored in sync storage.
- **activeTab.** Lets the extension blur the selection, an element, or a region on the current tab, and run a scan, after the user clicks the popup, uses a shortcut, or uses the context menu.
- **scripting.** Injects the content script into the current tab when a manual action runs. Registers the content scripts for auto-detect and share detection after the user grants site access.
- **contextMenus.** Adds the "Blur selection" and "Blur an element" items to the page context menu.
- **commands.** Registers the Alt+Shift+B shortcut (blur the selection) and the Alt+Shift+P shortcut (apply the next profile).
- **Optional host permissions, http://*/* and https://*/*.** Needed for automatic detection on pages the user has not clicked on. The extension requests them only when the user chooses "Allow auto-detect on all sites" in the popup. Chrome shows its own warning at that point. Without this permission, the extension works only on pages where the user runs a manual action.

The manifest does not request `<all_urls>` or `host_permissions`.

## Data use disclosures

Confirm each answer against the current Chrome Web Store data-use form before submitting. The form changes over time.

- **Data sold to third parties.** No.
- **Data used or transferred for purposes unrelated to the single purpose.** No.
- **Data used to determine creditworthiness or for lending.** No.
- **Data collected by the developer.** None. The developer runs no server and receives no data from the extension.
- **Data processed by the extension.** The extension reads the text of web pages in the browser to find sensitive patterns. That text can include personal, financial, or authentication information. All of this processing is local. None of it is transmitted or stored off the device.
- **Data stored by the extension.** Settings, the blur records for each site, and profiles, in `chrome.storage.local` on the user's device.
- **Certification.** Confirm the answers match the behavior described in [PRIVACY.md](../PRIVACY.md) before you certify.

## Privacy policy

Use the text of [PRIVACY.md](../PRIVACY.md) as the privacy policy. Host it at a public URL and enter that URL in the dashboard. The dashboard asks for a privacy policy URL when an extension handles user data. Do not use a placeholder URL.

## Developer registration

Publishing requires a Chrome Web Store developer account. Registration has a one-time fee. Check the current amount on the developer dashboard before you pay. The fee is charged once per developer account, not per extension.

## Before submitting

- Replace the donation placeholder in `src/shared/constants.ts`.
- Add screenshots. The store icon comes from `assets/icons/icon-128.png`.
- Complete the manual checks listed in the README.
- Confirm the permission justifications and data-use answers against the current form.
