# Agent Safe Mode

A Chrome extension that keeps your browser AI agent working without interference, from other extensions and from other AI agents.

![Agent Safe Mode popup](docs/popup.png)

## The problem

Browser AI agents click, type and fill in forms for you. They share the browser with all your other extensions, and some of those (ad blockers, VPNs, translators, coupon tools) change the pages and network traffic the agent relies on. The agent then misreads the page or fails the task.

It gets worse when two or more AI agent extensions are on at the same time. They act on the same tabs and one ends up stopping or undoing the other.

The usual advice is "disable other extensions that might interfere", without saying which ones. Agent Safe Mode tells you which ones and does it for you.

## What it does

- **Scan**: lists your installed extensions and their permissions.
- **Rate**: gives each one a risk level (High, Medium, Low, Safe) with the reasons in plain language.
- **Safe Mode on**: one click switches off the risky extensions while your agent works. The icon shows "ON".
- **Agent guard**: one agent leads, and other AI agents are paused so they can't take over its tabs. An agent switched on or installed during the session is paused too, with a notification.
- **Safe Mode off**: one click turns back on exactly the extensions Safe Mode switched off or paused. Nothing else is touched.

## Install

The extension is not on the Chrome Web Store yet.

1. Get a copy of this repository from the owner (see License).
2. Open `chrome://extensions` and switch on **Developer mode**.
3. Click **Load unpacked** and choose the `extension/` folder.
4. Pin Agent Safe Mode to the toolbar.

## How to use

1. Click the Agent Safe Mode icon to see your extensions and their risk.
2. Choose what gets switched off: **High risk only**, or **High + Medium risk** (default).
3. Tick **Keep on** for any extension you trust.
4. If you have more than one agent, pick the one under **Agent working now**.
5. Under **If another agent starts**, choose **Pause it** (default) or **Only warn me** (nothing is paused, you just get a warning).
6. Click **Turn on Safe Mode**. When the agent is done, click again to turn it off.

If Safe Mode pauses an agent you want, click **Let it run** in the popup or in the notification. It stays on for the rest of the session.

Official agent extensions are recognised by their Chrome Web Store ID, not their name, so lookalikes are not trusted.

## Limits

- It judges extensions by their permissions, not their behavior. High risk means an extension is able to interfere, not that it is malicious.
- The agent guard only sees agents that are extensions. Agents built into the browser, or separate browsers, can't be paused.
- Extensions managed by your organization's admin can't be switched off.
- Built and tested for Chrome. Edge, Brave and Opera are untested.

## Privacy

Agent Safe Mode uses only three permissions: `management`, `storage` and `notifications`. It can't read websites, chats or passwords, and it sends no data anywhere. See [PRIVACY.md](PRIVACY.md).

## Development

```
npm test              # unit tests
npm install
npm run test:e2e      # loads the extension in Chrome; CHROME_CHANNEL=chromium for Playwright's Chromium
```

A bilingual (English and Arabic) explainer is in [docs/](docs/).

## License

Copyright (c) 2026 Abdelali Ouhsine. All rights reserved. You may view the code, but you may not copy, change, share or sell it without written permission. See [LICENSE](LICENSE).
