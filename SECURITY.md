# Security Policy

Free Blur Content handles text that people want to keep private, so security reports matter to us. Thank you for taking the time to report a problem responsibly.

## Reporting a vulnerability

Please do not open a public issue, pull request, or discussion for a security problem.

Report it privately through GitHub's **private vulnerability reporting** for this repository: open the **Security** tab and choose **Report a vulnerability**.

If that option is not available, contact the maintainer through the contact details on the repository profile.

Include these details when you can:

- The version of the extension, the browser, and the operating system.
- The steps to reproduce the problem, with a test page if possible.
- What an attacker could do, and what data it would expose.
- Whether you have already shared the report with anyone else.

Use fake data in any proof of concept. Do not test against pages or accounts that you do not own.

## Response times

This is a volunteer project. We aim to:

- Acknowledge your report within 7 days.
- Confirm whether the problem is valid, and tell you how we plan to fix it.
- Fix confirmed problems in a new release, then credit you in the changelog if you want credit.

We will ask you to keep the report private until a fix is released. For fixes that take more than 90 days, we will agree on a timeline with you.

## What is in scope

- Ways for a web page to read, change, or leak data that the extension stores or sees.
- Ways for a web page to bypass the blur, or to make the extension blur or uncover content in ways the user did not choose.
- Any network request, telemetry, or remote code that the extension should not contain.
- Problems in the manifest permissions, the content script registration, or the message handling between the parts of the extension.
- Import or export code that a crafted profile file could exploit.

## What is out of scope

- Detection gaps, such as a secret pattern the extension does not recognize. Report these as normal issues. They are known limits of heuristic detection.
- Issues that require control of the browser or the operating system.
- The screen-share limit that the extension documents: it cannot see shares that start outside the page.
- Problems in third-party sites that the extension runs on.

## Known risks

These are known and documented risks. You can still help by suggesting better fixes.

- A page can dispatch the events that the screen-share bridge listens for, so it can trigger the cover for a few seconds. The extension limits how often the cover can appear.
- Text blurs store the literal text that you selected, in `chrome.storage.local`, so the extension can find it again. Exported profiles contain the same text. See [PRIVACY.md](PRIVACY.md).

## Supported versions

Only the latest release receives security fixes.
